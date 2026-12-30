# Media slots

The public site is video- and podcast-ready. The media files themselves are not stored in this repository: the small film and the podcast episode are served from the project's media domain, so a check-out stays small and the film can be replaced without changing the site.

| Slot | Where it appears | Source or destination |
| :--- | :--- | :--- |
| Film | `index.html` hero and `film.html` | `https://cdn-media.otrobonita.com/videos/the-biography-of-sneaky-pete_small.mp4` |
| Film poster | `assets/biography-poster.webp` | a frame from the supplied film at 00:00:03 |
| Film captions | `media/the-biography-of-sneaky-pete.en.vtt` | English cues, timed to draft v01 |
| Film transcript | `film-transcript.html` | timecoded transcript of draft v01 |
| Film workflow | `film.html` | `media/the-biography-of-sneaky-pete.workflow.json`, see [The workflow](#the-workflow) |
| Podcast | `podcast.html` | `https://cdn-media.otrobonita.com/audio/podcasts/sneaky-pete/Sneaky_Pete_Catches_AI_Code_Vulnerabilities.m4a` |
| Podcast transcript | `podcast-transcript.html` | placeholder page; replace the body with the transcript |

The logo is `assets/logo.webp`, rendered from the owner's `sneaky-pete-logo-badge-color.webp`.

The captions and the film transcript follow the cut that is on the media domain now. When a new cut replaces it, update the cue times, the transcript and the running time together. The two texts use the same words. Keep the video and audio links on the media domain rather than adding the files to Git.

## The workflow

`the-biography-of-sneaky-pete.workflow.json` is the ComfyUI graph behind the film. Open it in ComfyUI with a drag and drop. It has two sections that run on their own:

- **A. Animate a still.** One image and a line of direction become a clip of 5 seconds, at 16 frames a second.
- **B. Pete speaks.** One image of a face and one recorded line become a clip with lip sync, at 25 frames a second.

The images and the voice lines are not in this repository, so the two image nodes and the audio node show a missing file at first. Choose your own. The voice is made outside the graph, and the clips are cut together in a video editor.

The graph uses only nodes that come with ComfyUI. It was made with version 0.49.3 and run on one GPU with 48 GB of memory; smaller cards are not tested. It loads these model files:

| Section | File | Folder in `models/` |
| :--- | :--- | :--- |
| A | `wan2.2_i2v_high_noise_14B_fp8_scaled.safetensors` | `diffusion_models` |
| A | `wan2.2_i2v_low_noise_14B_fp8_scaled.safetensors` | `diffusion_models` |
| A | `wan2.2_i2v_lightx2v_4steps_lora_v1_high_noise.safetensors` | `loras` |
| A | `wan2.2_i2v_lightx2v_4steps_lora_v1_low_noise.safetensors` | `loras` |
| A | `wan_2.1_vae.safetensors` | `vae` |
| A and B | `umt5_xxl_fp8_e4m3fn_scaled.safetensors` | `text_encoders` |
| B | `Wan2_1-I2V-14B-480p_fp8_e4m3fn_scaled_KJ.safetensors` | `diffusion_models` |
| B | `lightx2v_I2V_14B_480p_cfg_step_distill_rank64_bf16.safetensors` | `loras` |
| B | `wan2.1_infiniteTalk_multi_fp16.safetensors` | `model_patches` |
| B | `Wan2_1_VAE_bf16.safetensors` | `vae` |
| B | `wav2vec2-chinese-base_fp16.safetensors` | `audio_encoders` |

Each model has its own license. Read it before you use the model.
