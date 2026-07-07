from fastapi import FastAPI

from rdgcs_agent.schemas import ContentType, IntentAnalysis, IntentRequest, SuggestedQuestion

app = FastAPI(title="RDGCS Agent Worker", version="0.1.0")


@app.get("/health")
def health() -> dict[str, str | bool]:
    return {"ok": True, "service": "rdgcs-agent"}


@app.post("/intent/analyze")
def analyze_intent(request: IntentRequest) -> IntentAnalysis:
    content_type = request.content_type or infer_content_type(request.raw_input)

    if content_type == ContentType.video:
        return IntentAnalysis(
            content_type=content_type,
            user_goal="video prompt pack",
            intent_summary=request.raw_input,
            known_fields=["theme", "duration_or_format", "main_event"],
            missing_fields=["visual_style", "shot_count", "camera_language", "micro_actions"],
            suggested_tags={
                "format": ["short film"],
                "duration": ["30 seconds"],
                "genre": ["suspense sci-fi"],
                "subject": ["man", "old phone"],
                "narrative_event": ["discovers tomorrow's memories"],
            },
            suggested_questions=[
                SuggestedQuestion(
                    field="visual_style",
                    question="希望视频呈现哪种视觉风格？",
                    options=["cinematic realism", "anime", "commercial", "documentary"],
                )
            ],
            confidence=0.76,
        )

    if content_type == ContentType.short_drama:
        return IntentAnalysis(
            content_type=content_type,
            user_goal="production bible",
            intent_summary=request.raw_input,
            known_fields=["source_story", "adaptation_target"],
            missing_fields=["episode_length", "character_visuals", "scene_style", "shot_density"],
            suggested_tags={
                "source": ["story or novel"],
                "output": ["short drama production bible"],
                "structure": ["characters", "scenes", "shots"],
            },
            suggested_questions=[
                SuggestedQuestion(
                    field="episode_length",
                    question="希望每集大约多长？",
                    options=["30 seconds", "1 minute", "3 minutes"],
                )
            ],
            confidence=0.72,
        )

    return IntentAnalysis(
        content_type=ContentType.image,
        user_goal="image generation",
        intent_summary=request.raw_input,
        known_fields=["subject", "scene", "style"],
        missing_fields=["composition", "lighting", "camera", "aspect_ratio", "negative_constraints"],
        suggested_tags={
            "subject": ["young woman"],
            "scene": ["rainy night", "neon street"],
            "style": ["cyberpunk", "cinematic"],
            "usage": ["mobile wallpaper"],
            "aspect_ratio": ["9:16"],
            "constraints": ["no text", "no watermark"],
        },
        suggested_questions=[
            SuggestedQuestion(
                field="aspect_ratio",
                question="需要什么画面比例？",
                options=["9:16", "1:1", "16:9", "4:5"],
            )
        ],
        confidence=0.82,
    )


def infer_content_type(raw_input: str) -> ContentType:
    if any(token in raw_input for token in ["小说", "短剧", "剧本"]):
        return ContentType.short_drama
    if any(token in raw_input for token in ["视频", "短片", "秒"]):
        return ContentType.video
    return ContentType.image
