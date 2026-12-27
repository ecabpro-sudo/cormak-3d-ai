# Cormak 3D AI for Kimi

Cormak 3D AI is a Kimi Code CLI plugin that creates downloadable GLB product models from descriptions or photos. Cormak returns a credit quote and job ID, then provides progress and a time-limited result link.

[Русский](docs/ru.md) · [Cormak](https://cormak.app/) · [3D Studio](https://app.cormak.app/3d) · [Cormak API docs](https://cormak.app/api/docs)

## Install in Kimi Code

Use Node.js 22 or later and [Kimi Code CLI](https://moonshotai.github.io/kimi-code/en/guides/getting-started.html). Use a Pro, Business or Elite Cormak account to create a [Cormak API key](https://app.cormak.app/api). Inject `CORMAK_API_KEY` into the environment from your secret manager before starting `kimi`. For photos, set `CORMAK_3D_INPUT_DIR` to the absolute path of a dedicated folder that contains only the photos you want to make available. Use relative names inside that folder in your prompts. A Cormak key and the model provider's credentials are separate.

```text
/plugins install https://github.com/ecabpro-sudo/cormak-3d-ai/tree/main/kimi
/reload
/mcp
```

| Command | Example |
| --- | --- |
| `/cormak-3d-ai:models` | Discover live model tiers. |
| `/cormak-3d-ai:quote medium` | Get the maximum price for a tier. |
| `/cormak-3d-ai:generate Make a desk lamp GLB from lamp-front.jpg and lamp-side.jpg` | Quote and prepare a photo-based model. |
| `/cormak-3d-ai:status <job-id>` | Check progress and retrieve the private GLB link. |
| `/cormak-3d-ai:credits` | Check the Cormak AI wallet and AI consent. |

## FAQ

**How do I generate a 3D model in Kimi Code?** Start with a text description or one to four PNG, JPEG or WebP photos. Confirm the inputs and AI-credit ceiling. Cormak queues the job and returns an ID.

**What 3D format can I download?** GLB, the binary form of glTF. Check a completed job again to refresh an expired download link.

**Can I use it for ecommerce?** Yes. Review shape, texture and dimensions before using the resulting GLB in a storefront viewer or an interactive product demo.

**Is this Kimi's 3D Make feature?** It is a Cormak plugin installed into Kimi Code. Generation runs on Cormak and uses Cormak AI credits.

[Security](SECURITY.md) · [MIT license](LICENSE)
