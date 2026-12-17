import { Actor, log } from 'apify';

const API_URL = 'https://npiregistry.cms.hhs.gov/api/';

function cleanText(value) {
    if (value === null || value === undefined) return '';
    return String(value).replace(/\s+/g, ' ').trim();
}

function titleCase(str) {
    const s = cleanText(str);
    if (!s) return '';
    return s.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase());
}

async function fetchJsonWithRetry(url, maxRetries = 3) {
    let lastError = null;
    for (let attempt = 1; attempt <= maxRetries; attempt++) {
        try {
            const response = await fetch(url, {
                method: 'GET',
                headers: {
                    Accept: 'application/json',
                    'User-Agent': 'b2bdataforge-npi-providers-mcp/0.1 (+https://apify.com/b2bdataforge)',
                },
            });

            if (response.status === 429 || response.status >= 500) {
                const waitMs = 1000 * attempt * attempt;
                log.warning(`CMS NPI API returned HTTP ${response.status}. Retrying in ${waitMs}ms (${attempt}/${maxRetries}).`);
                await new Promise((r) => setTimeout(r, waitMs));
                continue;
            }

            if (!response.ok) {
                const text = await response.text().catch(() => '');
                throw new Error(`CMS NPI API HTTP ${response.status}: ${text.slice(0, 400)}`);
            }

            return await response.json();
        } catch (err) {
            lastError = err;
            if (attempt < maxRetries) {
                const waitMs = 800 * attempt;
                log.warning(`Network error (${attempt}/${maxRetries}): ${err.message}. Retrying in ${waitMs}ms.`);
                await new Promise((r) => setTimeout(r, waitMs));
            }
        }
    }
    throw lastError || new Error('Failed to fetch from CMS NPPES NPI API after retries.');
}

await Actor.init();

const startedAt = Date.now();
const input = (await Actor.getInput()) || {};

let taxonomyDescription = cleanText(input.taxonomyDescription);
const organizationName = cleanText(input.organizationName);
const firstName = cleanText(input.firstName);
const lastName = cleanText(input.lastName);
const enumerationType = cleanText(input.enumerationType) || 'ALL';
const stateCode = cleanText(input.state).toUpperCase();
const city = cleanText(input.city);
const postalCode = cleanText(input.postalCode);
const maxItems = Math.min(Math.max(Number(input.maxItems) || 50, 1), 1200);

// CMS NPPES requires at least one primary search criterion beyond state/enumeration_type
if (!taxonomyDescription && !organizationName && !firstName && !lastName && !city && !postalCode) {
    taxonomyDescription = 'Cardiology';
}

log.info('Starting CMS NPPES NPI Registry extraction.', {
    taxonomyDescription: taxonomyDescription || null,
    organizationName: organizationName || null,
    firstName: firstName || null,
    lastName: lastName || null,
    enumerationType,
    state: stateCode || null,
    city: city || null,
    postalCode: postalCode || null,
    maxItems,
});

let skip = 0;
let totalSaved = 0;
let requestsMade = 0;
const seenNpis = new Set();

while (totalSaved < maxItems && skip <= 1000) {
    const remaining = maxItems - totalSaved;
    const limit = Math.min(200, remaining);

    const params = new URLSearchParams();
    params.set('version', '2.1');
    params.set('limit', String(limit));
    params.set('skip', String(skip));

    if (taxonomyDescription) params.set('taxonomy_description', taxonomyDescription);
    if (organizationName) params.set('organization_name', organizationName);
    if (firstName) params.set('first_name', firstName);
    if (lastName) params.set('last_name', lastName);
    if (enumerationType === 'NPI-1' || enumerationType === 'NPI-2') {
        params.set('enumeration_type', enumerationType);
    }
    if (/^[A-Z]{2}$/.test(stateCode)) params.set('state', stateCode);
    if (city) params.set('city', city);
    if (postalCode) params.set('postal_code', postalCode);

    const requestUrl = `${API_URL}?${params.toString()}`;
    requestsMade += 1;

    const data = await fetchJsonWithRetry(requestUrl);
    if (Array.isArray(data?.Errors) && data.Errors.length > 0) {
        throw new Error(`CMS NPI API validation error: ${data.Errors.map((e) => e.description || e.field).join('; ')}`);
    }

    const results = Array.isArray(data?.results) ? data.results : [];
    if (results.length === 0) break;

    const batch = [];
    for (const item of results) {
        if (totalSaved + batch.length >= maxItems) break;

        const npi = cleanText(item?.number);
        if (!npi || seenNpis.has(npi)) continue;
        seenNpis.add(npi);

        const basic = item?.basic || {};
        const isOrg = item?.enumeration_type === 'NPI-2';
        const entityType = isOrg ? 'Organization' : 'Individual';

        const providerName = isOrg
            ? cleanText(basic.organization_name) || 'Unknown Organization'
            : cleanText([basic.first_name, basic.middle_name, basic.last_name].filter(Boolean).join(' ')) || 'Unknown Provider';

        const taxonomies = Array.isArray(item?.taxonomies) ? item.taxonomies : [];
        const primaryTax = taxonomies.find((t) => t?.primary) || taxonomies[0] || {};
        const specialty = cleanText(primaryTax.desc) || 'Not specified';

        const addresses = Array.isArray(item?.addresses) ? item.addresses : [];
        const locAddr = addresses.find((a) => a?.address_purpose === 'LOCATION') || addresses[0] || {};
        const addrCity = titleCase(locAddr.city);
        const addrState = cleanText(locAddr.state).toUpperCase() || 'N/A';
        const location = addrCity && addrState !== 'N/A'
            ? `${addrCity}, ${addrState}`
            : addrCity || (addrState !== 'N/A' ? addrState : 'United States');

        const phone = cleanText(locAddr.telephone_number) || 'Not listed';
        const fax = cleanText(locAddr.fax_number) || null;
        const fullAddress = cleanText([locAddr.address_1, locAddr.address_2, locAddr.city, locAddr.state, locAddr.postal_code].filter(Boolean).join(', ')) || null;
        const status = basic.status === 'A' ? 'Active' : (cleanText(basic.status) || 'Active');

        const authOfficial = cleanText([
            basic.authorized_official_first_name,
            basic.authorized_official_last_name,
            basic.authorized_official_title_or_position ? `(${basic.authorized_official_title_or_position})` : '',
        ].filter(Boolean).join(' ')) || null;

        batch.push({
            npi,
            providerName,
            entityType,
            specialty,
            phone,
            location,
            state: addrState,
            status,
            registryUrl: `https://npiregistry.cms.hhs.gov/provider-view/${encodeURIComponent(npi)}`,
            credential: cleanText(basic.credential) || null,
            taxonomyCode: cleanText(primaryTax.code) || null,
            fax,
            address: fullAddress,
            postalCode: cleanText(locAddr.postal_code) || null,
            enumerationDate: cleanText(basic.enumeration_date) || null,
            lastUpdated: cleanText(basic.last_updated) || null,
            authorizedOfficial: authOfficial,
            scrapedAt: new Date().toISOString(),
        });
    }

    if (batch.length > 0) {
        await Actor.pushData(batch);
        totalSaved += batch.length;
    }

    skip += results.length;
    if (results.length < limit) break;
}

const metrics = {
    itemsSaved: totalSaved,
    requestsMade,
    durationMs: Date.now() - startedAt,
    filtersApplied: {
        taxonomyDescription: taxonomyDescription || null,
        organizationName: organizationName || null,
        enumerationType,
        state: stateCode || null,
        city: city || null,
        postalCode: postalCode || null,
    },
};

await Actor.setValue('RUN_METRICS', metrics);
log.info('CMS NPPES NPI Registry extraction completed.', metrics);

await Actor.exit();
