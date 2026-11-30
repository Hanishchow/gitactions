# Vision-language model video workflow: research plan

Status: proposed, not connected and not validated. The current website previews video and accepts manual entries. The separate app has a rule-based extractor. No VLM is currently running behind the public website.

## Candidate models

- [SmolVLM2-2.2B-Instruct](https://huggingface.co/HuggingFaceTB/SmolVLM2-2.2B-Instruct): a small general video/image model worth testing first on celure's 14 GB RAM and Intel integrated graphics. Its actual memory, CPU performance and compatibility on celure are unmeasured; no seizure-specific accuracy is implied.
- [Qwen2.5-VL](https://github.com/QwenLM/Qwen2.5-VL): open model family with video input, including a 3B variant. A comparison candidate if it runs acceptably; check the exact model's licence and hardware requirements.
- [Seizure-Semiology-Suite](https://github.com/LinaZhangUCLA/SeizureSemiologySuite): specialist benchmark and evaluation structure, not an available pretrained checkpoint in the current checkout. The footage and specialist weights have not been obtained.

## Proposed chain

1. User explicitly selects a video and establishes permission for the selected processing and retention. Validate format and size; expose upload progress and a delete control.
2. Select or annotate event boundaries. Decode timestamped frames at a documented rate, preserving time; reject or abstain on corrupted, short, occluded or insufficient clips. Sampling may miss rapid events.
3. A dedicated local service loads the chosen VLM and returns structured observations, each with a yes/no/unknown value, time range and visible evidence. It must not infer a diagnosis, confidence score or unseen signs. See `S3-INSPIRED-VIDEO-REVIEW.md`.
4. Validate the response against a strict schema; reject malformed values, incorrect timestamps and unsupported fields. Surface failures rather than inventing observations.
5. A person reviews the observations. Until independently validated, do not use VLM output to set the diagnostic probability automatically. The current prototype remains research-only.
6. Before any patient use, evaluate the frozen complete workflow against independent expert annotations and an appropriate clinical reference on patient-separated, representative real videos, including missing and poor-quality footage; report errors and abstentions by feature. Obtain clinical, ethics, privacy and regulatory review as applicable.

EEG and genetics are separate: a general visual model cannot validate raw EEG or determine gene–drug safety. They require their own data processing, evidence and specialist review. The public GitHub Pages site is static, so it cannot itself host the proposed inference service. No server, VLM, upload API or external data transfer is enabled by this document.
