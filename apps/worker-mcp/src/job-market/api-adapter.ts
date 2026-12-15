/**
 * ToS-compliant job API adapter.
 * Only calls configured legal APIs (e.g. Adzuna). Never scrapes blocked sites.
 */

export interface JobMarketListing {
  title: string;
  company?: string;
  location?: string;
  description_snippet?: string;
  source: string;
  url?: string;
}

export interface JobApiConfig {
  adzunaAppId?: string;
  adzunaAppKey?: string;
  country?: string;
}

export async function fetchCompliantJobListings(input: {
  title?: string;
  location?: string;
  config: JobApiConfig;
}): Promise<{ listings: JobMarketListing[]; sources_used: string[]; notes: string[] }> {
  const sources_used: string[] = [];
  const notes: string[] = [];
  const listings: JobMarketListing[] = [];

  const title = input.title?.trim();
  if (!title) {
    notes.push("No target title provided — skipped live job API queries.");
    return { listings, sources_used, notes };
  }

  if (input.config.adzunaAppId && input.config.adzunaAppKey) {
    try {
      const country = (input.config.country || "us").toLowerCase().slice(0, 2);
      const where = encodeURIComponent(input.location || "");
      const what = encodeURIComponent(title);
      const url =
        `https://api.adzuna.com/v1/api/jobs/${country}/search/1` +
        `?app_id=${encodeURIComponent(input.config.adzunaAppId)}` +
        `&app_key=${encodeURIComponent(input.config.adzunaAppKey)}` +
        `&results_per_page=5&what=${what}` +
        (where ? `&where=${where}` : "");
      const res = await fetch(url);
      if (!res.ok) {
        notes.push(`Adzuna request failed with HTTP ${res.status}`);
      } else {
        const body = (await res.json()) as {
          results?: Array<{
            title?: string;
            company?: { display_name?: string };
            location?: { display_name?: string };
            description?: string;
            redirect_url?: string;
          }>;
        };
        sources_used.push("adzuna");
        for (const row of body.results ?? []) {
          listings.push({
            title: row.title ?? title,
            company: row.company?.display_name,
            location: row.location?.display_name,
            description_snippet: row.description?.slice(0, 400),
            source: "adzuna",
            url: row.redirect_url,
          });
        }
      }
    } catch (err) {
      notes.push(
        `Adzuna adapter error: ${err instanceof Error ? err.message : String(err)}`,
      );
    }
  } else {
    notes.push(
      "Adzuna credentials not configured — using uploaded JD + taxonomy fallback only.",
    );
  }

  return { listings, sources_used, notes };
}
