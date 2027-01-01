export async function service() {
  const response = await fetch('/report/service.json', {
    cache:'no-store', redirect:'error', signal:AbortSignal.timeout(12000)
  });
  const config = await response.json();
  if (!response.ok || !/^https:\/\/bmr-bug-reports\.[a-z0-9-]+\.workers\.dev\/report$/.test(config.endpoint) ||
      !config.sitekey) throw Error('Configuration unavailable');
  return config;
}
