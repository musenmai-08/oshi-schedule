/* global AbortSignal, console, fetch, process */

const checkReady = async (url, fetchReady, timeoutMs) => {
  const signal = AbortSignal.timeout(timeoutMs);
  let response;
  try {
    response = await fetchReady(url, {
      headers: { accept: 'application/json' },
      cache: 'no-store',
      redirect: 'error',
      signal,
    });
  } catch {
    return signal.aborted ? 'timeout' : 'network_error';
  }
  if (response.status !== 200) {
    await response.body?.cancel();
    return `http_${response.status}`;
  }

  try {
    const body = await response.json();
    if (body?.data?.status === 'ready' && body.data.service === 'oshi-schedule-api') {
      return 'ready';
    }
    return 'invalid_body';
  } catch {
    return signal.aborted ? 'timeout' : 'invalid_body';
  }
};

export const createReadinessHandler =
  ({
    url,
    namespace,
    metricName,
    putMetricData,
    fetchReady = fetch,
    timeoutMs = 5_000,
    warn = console.warn,
  }) =>
  async ({ scheduledTime }) => {
    const timestamp = new Date(scheduledTime);
    if (Number.isNaN(timestamp.getTime())) throw new Error('Missing probe schedule timestamp');

    const result = await checkReady(url, fetchReady, timeoutMs);
    const healthy = result === 'ready';
    if (!healthy) warn(JSON.stringify({ event: 'readiness_probe_failed', reason: result }));
    await putMetricData({
      Namespace: namespace,
      MetricData: [
        { MetricName: metricName, Timestamp: timestamp, Unit: 'Count', Value: healthy ? 0 : 1 },
      ],
    });
  };

let runtimeHandler;
export const handler = async (event) => {
  // The Lambda Node.js runtime supplies AWS SDK v3.
  runtimeHandler ??= import('@aws-sdk/client-cloudwatch').then(({ CloudWatch }) => {
    const cloudWatch = new CloudWatch();
    return createReadinessHandler({
      url: process.env.READY_URL,
      namespace: process.env.METRIC_NAMESPACE,
      metricName: process.env.METRIC_NAME,
      putMetricData: (params) => cloudWatch.putMetricData(params),
    });
  });
  return (await runtimeHandler)(event);
};
