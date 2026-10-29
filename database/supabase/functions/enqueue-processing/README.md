# Recovered deployed source

Recovered read-only from production version 1 on 28 October 2026. JWT verification is enabled in the deployed function. This function is a legacy authenticated status lookup; despite its name it does not dispatch jobs. Current web queue routes own dispatch. Source recovery does not redeploy or delete the function.

The recovered source is preserved byte-for-byte, including its unpinned JSR import. Pinning or retiring it requires a separately validated deployment; do not silently deploy a changed dependency under this recovery record.
