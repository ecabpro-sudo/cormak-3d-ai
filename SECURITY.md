# Security and data handling

Set `CORMAK_API_KEY` in the process environment or in Gemini CLI's sensitive extension setting. Use a dedicated key with a low daily job limit. Revoke exposed or unused keys in [Cormak API settings](https://app.cormak.app/api). The local MCP adapter sends the key only to `https://api.cormak.app/v1` and rejects HTTP redirects. Price and model requests are public and omit credentials.

The photo adapter accepts only relative paths within its photo folder. Keep only intended input files in that folder. After user approval, the selected photos and description go to Cormak. The API checks the maximum cost and enforces the key's limits. Keep signed GLB links private and review your CLI model provider's conversation and tool-log retention settings.

Report security issues privately to [support@cormak.app](mailto:support@cormak.app). Keep credentials, signed links and customer files out of reports. [Cormak privacy](https://cormak.app/privacy/)
