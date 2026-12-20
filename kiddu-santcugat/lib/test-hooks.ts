/**
 * Test hooks (the kiddu_now clock cookie, KIDDU_SITE_OVERRIDES, KIDDU_NOW in the pipeline) can make
 * real parties and plans look expired, so they only work on a test machine: never on Netlify and
 * never against the remote Blobs store, whatever KIDDU_TEST_HOOKS says.
 */
export function testHooksOn(env: NodeJS.ProcessEnv = process.env): boolean {
  if (env.KIDDU_TEST_HOOKS !== '1') return false;
  const realData = env.NETLIFY_BLOBS_CONTEXT || env.AWS_LAMBDA_FUNCTION_NAME || env.NETLIFY || env.KIDDU_BLOBS_SITE_ID;
  return !realData;
}
