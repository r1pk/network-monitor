export const parseServerDuration = (response: Response): number => {
  const header = response.headers.get('server-timing');

  if (!header) {
    return 0;
  }

  const requestDuration = header.match(/(?:^|,\s*)cfReq(?:uest)?Dur(?:ation)?;\s*dur=([0-9.]+)/i);

  if (requestDuration) {
    return Number(requestDuration[1]);
  }

  let duration = 0;

  for (const match of header.matchAll(/(?:^|,\s*)cfSpeed[a-zA-Z]*;\s*dur=([0-9.]+)/gi)) {
    duration += Number(match[1]);
  }

  return duration;
};
