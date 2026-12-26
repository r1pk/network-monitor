const SERVER_DURATION_PATTERN = /\bcf(?:Req|Speed)\w*;\s*dur=([\d.]+)/gi;

export const parseServerDuration = (response: Response): number => {
  const header = response.headers.get('server-timing') ?? '';
  const matches = [...header.matchAll(SERVER_DURATION_PATTERN)];

  return matches.reduce((total, match) => total + Number(match[1]), 0);
};
