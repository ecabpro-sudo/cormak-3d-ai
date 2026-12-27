# Cormak 3D AI for Gemini CLI

**Cormak 3D AI is an AI 3D model generator for Gemini CLI.** Generate a GLB model from a description or one to four product photos. Cormak quotes the maximum, builds the model asynchronously and provides a private download link for an online store, catalog prototype or 3D workflow.

[Русский](docs/ru.md) · [Kimi Code edition](kimi/) · [Cormak](https://cormak.app/) · [3D Studio](https://app.cormak.app/3d) · [Cormak API docs](https://cormak.app/api/docs)

## Install and connect

Use Node.js 22 or later, current [Gemini CLI](https://geminicli.com/docs/get-started/installation/) and supported Gemini authentication. Google discontinued personal Google account sign-in for model requests in Gemini CLI in June 2026. Use API-key authentication or eligible enterprise sign-in. [Google announcement](https://github.com/google-gemini/gemini-cli/discussions/28017)

```bash
gemini extensions install https://github.com/ecabpro-sudo/cormak-3d-ai
gemini
```

Create a Cormak API key in [Cormak → API](https://app.cormak.app/api) with a Pro, Business or Elite account. Enter it when the extension installer prompts for it as a sensitive setting. To configure it later, use `gemini extensions config cormak-3d-ai CORMAK_API_KEY`. For automation, provide `CORMAK_API_KEY` in the process environment. Use the Cormak key only for Cormak. Configure Gemini independently.

For photo generation, put selected photos in `cormak-photos/` at the root of the Gemini workspace. Use relative names such as `mug-front.jpg`. Each file must be PNG, JPEG or WebP and at most 2.25 MB. The API accepts up to 10 MB of combined base64 data, so four large photos may need resizing.

## Commands and examples

| Command | Example |
| --- | --- |
| `/cormak-3d-ai:models` | List supported 3D tiers from Cormak. |
| `/cormak-3d-ai:quote` | `Quote medium quality in AI credits` |
| `/cormak-3d-ai:generate` | `Make a GLB of a matte white ceramic mug with a rounded handle` |
| `/cormak-3d-ai:generate` | `Create a catalog model from mug-front.jpg and mug-side.jpg` |
| `/cormak-3d-ai:status` | Check a job ID and get a fresh private link if complete. |
| `/cormak-3d-ai:credits` | See available Cormak AI credits and AI consent status. |

## FAQ

**What is Cormak 3D AI?** It connects Gemini CLI to the Cormak 3D generation API for models from text or photos.

**How do I create 3D models using AI?** Describe a single object or choose product photos, select a quality tier, and approve the maximum AI credits. Keep the job ID to check progress.

**Can I generate 3D models from product photos?** Yes. Provide one to four PNG, JPEG or WebP photos. Use clear product views and verify the generated geometry against the actual product.

**What 3D formats does Cormak support in this extension?** The API delivers GLB, the binary glTF format. Use your own 3D tools for post-processing and conversion when a workflow requires a different format.

**How can businesses use AI-generated 3D models?** Use reviewed models in storefront viewers, catalog prototypes, interactive demos or product mockups. Check dimensions and visual accuracy before publishing.

## Troubleshooting and support

Keep the same request ID and inputs if a start times out. The integration can search recent jobs by the original request ID. Ask for status again when a download link expires. For insufficient credits, AI consent or an invalid key, use the account controls in [Cormak](https://app.cormak.app/api). [Security](SECURITY.md) · [MIT license](LICENSE)
