const RELEASE_URL = "https://github.com/Yakkobi/EvoKey/releases/latest";
const TIMEOUT_MS = 15_000;

export const updateLinks = {
	download: `${RELEASE_URL}/download/EvoKey-Setup.exe`,
	news: RELEASE_URL,
	problem: "https://github.com/Yakkobi/EvoKey/issues",
};

// GitHub answers this address with the page of the newest version, which ends in its number.
export async function findNewestVersion() {
	const response = await fetch(RELEASE_URL, {
		method: "HEAD",
		redirect: "manual",
		headers: { "User-Agent": "EvoKey" },
		signal: AbortSignal.timeout(TIMEOUT_MS),
	});
	const version = response.headers.get("location")?.match(/\/tag\/v(\d+\.\d+\.\d+)$/)?.[1];
	if (!version) throw new Error(`GitHub didn't say which version is the newest (${response.status}).`);
	return version;
}

export function isNewer(version: string, than: string) {
	return Bun.semver.order(version, than) > 0;
}
