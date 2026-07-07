import type { ProductionBible, Shot, TagSet, VideoPromptPack } from "@rdgcs/core";

export function compileVideoPromptPack(input: {
  tags: TagSet["tags"];
  title?: string;
  targetProvider: string;
  targetModel: string;
  shotCount?: number;
  durationSeconds?: number;
}): VideoPromptPack {
  const requestedDuration = input.durationSeconds ?? parseDuration(first(input.tags.duration));
  const subject = first(input.tags.subject) || first(input.tags.character) || "main subject";
  const scenes = values(input.tags.scene, ["defined scene"]);
  const scene = scenes[0] ?? "defined scene";
  const style = input.tags.style?.join(", ") || "cinematic realism";
  const aspectRatio = first(input.tags.aspect_ratio) || first(input.tags.format);
  const action = first(input.tags.narrative_event) || first(input.tags.action) || "performs the central action";
  const beats = inferBeats(input.tags, { subject, scene, action });
  const shotCount = clampInt(
    input.shotCount ?? parseCount(first(input.tags.shot_count) || first(input.tags.shots)) ?? inferShotCount(beats, requestedDuration),
    3,
    8
  );
  const duration = requestedDuration ?? Math.max(12, shotCount * 4);
  const shotDurations = allocateDurations(duration, shotCount);
  const negative = [...(input.tags.constraints ?? []), "watermark", "subtitles", "jitter", "extra limbs"]
    .filter(Boolean)
    .join(", ");
  const shots = Array.from({ length: shotCount }, (_, index) =>
    buildShot({
      tags: input.tags,
      index,
      durationSeconds: shotDurations[index] ?? Math.max(1, duration / shotCount),
      subject,
      scenes,
      style,
      beats,
      negative
    })
  );

  return {
    type: "video_prompt_pack",
    title: input.title ?? "Video Prompt Pack",
    duration_seconds: duration,
    aspect_ratio: aspectRatio,
    director_brief: {
      target_provider: input.targetProvider,
      target_model: input.targetModel,
      style,
      scene,
      shot_count: shotCount,
      pacing: "clear readable action, stable continuity",
      editability: "each shot can be adjusted independently before video generation"
    },
    characters: [
      {
        name: subject,
        visual_description: input.tags.character_visuals?.join(", ") || subject
      }
    ],
    scenes: [
      {
        name: scene,
        visual_style: style,
        lighting: input.tags.lighting?.join(", ") || "motivated cinematic lighting"
      }
    ],
    continuity_notes: [
      "Keep character identity, wardrobe, props, lighting direction, and spatial geography consistent across shots.",
      "First and last frame prompts are editable anchors for shot-to-shot continuity."
    ],
    negative_prompt: negative,
    shots
  };
}

export function compileShortDramaBible(input: {
  sourceText: string;
  title?: string;
  episodeCount: number;
  episodeDurationSeconds?: number;
  shotsPerEpisode?: number;
  aspectRatio?: string;
  targetProvider: string;
  targetModel: string;
}): ProductionBible {
  const title = input.title || makeTitle(input.sourceText);
  const protagonist = inferBetween(input.sourceText, ["主角", "男主", "女主"]) || "主角";
  const conflict = inferConflict(input.sourceText);
  const scenes = inferDramaScenes(input.sourceText);
  const storyBeats = inferStoryBeats(input.sourceText, input.episodeCount, conflict);
  const episodeDurationSeconds = input.episodeDurationSeconds ?? 30;
  const shotsPerEpisode = input.shotsPerEpisode ?? 5;
  const aspectRatio = input.aspectRatio ?? "9:16";
  const characters = inferDramaCharacters(input.sourceText, protagonist, conflict);
  const episodePacks = Array.from({ length: input.episodeCount }, (_, index) =>
    compileVideoPromptPack({
      tags: {
        subject: [protagonist],
        character_visuals: [characters[0]?.visual_description ?? protagonist],
        scene: scenes.map((scene) => scene.name),
        style: ["vertical short drama", "cinematic realism", "mobile-first blocking"],
        aspect_ratio: [aspectRatio],
        duration: [`${episodeDurationSeconds} seconds`],
        shot_count: [String(shotsPerEpisode)],
        narrative_beats: [storyBeats[index] ?? conflict],
        shot_size: ["wide shot", "medium shot", "close-up", "over-the-shoulder"],
        camera_angle: ["eye-level", "slight low angle", "over-the-shoulder"],
        camera_movement: ["slow handheld push-in", "static hold", "subtle tracking"],
        micro_actions: ["hesitation", "quick glance", "tight breath", "finger tremble", "half step back"],
        constraints: ["no subtitles", "no watermark", "consistent character identity"]
      },
      title: `${title} 第 ${index + 1} 集视频生产包`,
      targetProvider: input.targetProvider,
      targetModel: input.targetModel,
      shotCount: shotsPerEpisode,
      durationSeconds: episodeDurationSeconds
    })
  );
  const episodes = Array.from({ length: input.episodeCount }, (_, index) => ({
    episode_id: `ep_${String(index + 1).padStart(2, "0")}`,
    order: index + 1,
    title: `${title} 第 ${index + 1} 集`,
    logline: `${protagonist}在${pick(scenes, index, scenes[0]!).name}遭遇${storyBeats[index] ?? conflict}。`,
    story_beat: storyBeats[index] ?? conflict,
    hook: index === 0 ? "开场 3 秒抛出异常信息或强冲突画面。" : "用上集未解决的信息差重新抓住注意力。",
    cliffhanger: index < input.episodeCount - 1 ? "结尾给出新的信息差或行动选择。" : "保留下一段生成空间，同时完成当前冲突的阶段性反转。",
    runtime_seconds: episodeDurationSeconds,
    scenes: [
      {
        scene_id: `ep_${String(index + 1).padStart(2, "0")}_scene_01`,
        order: 1,
        location: pick(scenes, index, scenes[0]!).location,
        story_beat: storyBeats[index] ?? conflict,
        action: buildEpisodeAction(protagonist, storyBeats[index] ?? conflict),
        dialogue: buildDialogueBeats(protagonist, index, conflict),
        shots: episodePacks[index]?.shots ?? []
      }
    ]
  }));

  const pack = episodePacks[0] ?? compileVideoPromptPack({
    tags: {
      subject: [protagonist],
      scene: scenes.map((scene) => scene.name),
      style: ["vertical short drama", "cinematic realism"],
      aspect_ratio: [aspectRatio],
      duration: [`${episodeDurationSeconds} seconds`],
      narrative_event: [conflict],
      constraints: ["no subtitles", "no watermark"]
    },
    title: `${title} 首集视频生产包`,
    targetProvider: input.targetProvider,
    targetModel: input.targetModel,
    shotCount: shotsPerEpisode,
    durationSeconds: episodeDurationSeconds
  });

  return {
    type: "production_bible",
    title,
    source_summary: summarizeSource(input.sourceText),
    logline: `${protagonist}面对${conflict}，在连续反转中做出选择。`,
    format: {
      content_type: "short_drama",
      episode_count: input.episodeCount,
      episode_duration_seconds: episodeDurationSeconds,
      aspect_ratio: aspectRatio,
      shots_per_episode: shotsPerEpisode
    },
    adaptation_plan: {
      source_length: input.sourceText.length,
      structure: "小说/故事片段 -> 角色/场景 -> 集纲 -> 分场剧本 -> 镜头级 video prompt pack",
      pacing: "前三秒给钩子，每集结尾保留信息差或行动选择。",
      target_platform: "vertical short video"
    },
    genre: inferGenre(input.sourceText),
    characters,
    scenes,
    episodes,
    props: inferProps(input.sourceText).map((prop, index) => ({
      prop_id: `prop_${String(index + 1).padStart(2, "0")}`,
      name: prop,
      continuity_note: "出现位置、持有者和状态变化需要跨集记录。"
    })),
    visual_style_guide: {
      framing: "竖屏优先，人物面部和关键道具保持清晰可读。",
      lighting: "用高对比动机光强化悬念和反转。",
      performance: "短句台词配合微表情，避免大段旁白。",
      editing: "每集 3-8 镜头，动作因果清楚，结尾留钩子。"
    },
    continuity_notes: [
      "角色外观、服装、道具、空间关系需要跨集锁定。",
      "每集结尾保留明确钩子，便于短视频连载。",
      "首集 video_prompt_pack 可直接进入视频生成队列，后续集可按 episodes.scenes[].shots 派生。"
    ],
    video_prompt_pack: pack
  };
}

function first(values?: string[]) {
  return values?.find((value) => value.trim().length > 0);
}

function values(inputValues: string[] | undefined, fallback: string[]) {
  const cleaned = inputValues?.map((value) => value.trim()).filter(Boolean) ?? [];
  return cleaned.length > 0 ? cleaned : fallback;
}

function parseDuration(value?: string) {
  if (!value) return undefined;
  const match = value.match(/(\d+(?:\.\d+)?)/);
  if (!match?.[1]) return undefined;
  return Number(match[1]);
}

function parseCount(value?: string) {
  if (!value) return undefined;
  const match = value.match(/(\d+)/);
  if (!match?.[1]) return undefined;
  return Number(match[1]);
}

function inferShotCount(beats: string[], durationSeconds?: number) {
  if (beats.length >= 3) return clampInt(beats.length, 3, 8);
  if (!durationSeconds) return 4;
  if (durationSeconds <= 12) return 3;
  if (durationSeconds <= 24) return 4;
  if (durationSeconds <= 45) return 5;
  if (durationSeconds <= 75) return 6;
  return 8;
}

function clampInt(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, Math.round(value)));
}

function allocateDurations(totalSeconds: number, shotCount: number) {
  const base = Number((totalSeconds / shotCount).toFixed(2));
  return Array.from({ length: shotCount }, (_, index) => {
    if (index < shotCount - 1) return base;
    return Number(Math.max(0.1, totalSeconds - base * (shotCount - 1)).toFixed(2));
  });
}

function inferBeats(tags: TagSet["tags"], context: { subject: string; scene: string; action: string }) {
  const explicitBeats = splitTagValues(tags.narrative_beats)
    .concat(splitTagValues(tags.story_beats))
    .concat(splitTagValues(tags.beats));
  if (explicitBeats.length > 0) return unique(explicitBeats);

  const narrative = splitTagValues(tags.narrative_event)
    .concat(splitTagValues(tags.action))
    .concat(splitTagValues(tags.storyline));
  if (narrative.length >= 3) return unique(narrative);

  return [
    `Establish ${context.subject} in ${context.scene}`,
    `${context.subject} notices the first important change`,
    context.action,
    `${context.subject} reacts and pushes the action forward`,
    `${context.subject} reaches a clear visual end beat`
  ];
}

function buildShot(input: {
  tags: TagSet["tags"];
  index: number;
  durationSeconds: number;
  subject: string;
  scenes: string[];
  style: string;
  beats: string[];
  negative: string;
}): Shot {
  const order = input.index + 1;
  const scene = pick(input.scenes, input.index, "defined scene");
  const shotSize = pick(
    values(input.tags.shot_size, ["wide shot", "medium shot", "close-up", "medium close-up"]),
    input.index,
    "medium shot"
  );
  const cameraMovement = pick(
    values(input.tags.camera_movement ?? input.tags.camera, ["static hold", "slow push-in", "gentle tracking", "subtle handheld"]),
    input.index,
    "slow push-in"
  );
  const cameraAngle = pick(
    values(input.tags.camera_angle, ["eye-level", "slight low angle", "over-the-shoulder"]),
    input.index,
    "eye-level"
  );
  const lens = pick(
    values(input.tags.lens, ["35mm cinematic lens", "50mm portrait lens", "24mm environmental lens"]),
    input.index,
    "35mm cinematic lens"
  );
  const beat = pick(input.beats, input.index, "performs the central action");
  const microActions = microActionsForShot(input.tags.micro_actions, input.index);
  const transition = pick(values(input.tags.transition, ["cut", "match cut", "soft dissolve"]), input.index, "cut");
  const firstFramePrompt =
    pick(input.tags.first_frame, input.index, "") ||
    `${shotSize}, ${cameraAngle}, ${input.subject} in ${scene}, ${input.style}, start of beat: ${beat}`;
  const lastFramePrompt =
    pick(input.tags.last_frame, input.index, "") ||
    `${input.subject} ends beat ${order} in ${scene}, continuity preserved, ready for ${transition}`;

  return {
    shot_id: `shot_${String(order).padStart(3, "0")}`,
    order,
    duration_seconds: input.durationSeconds,
    story_beat: beat,
    scene,
    shot_size: shotSize,
    camera_angle: cameraAngle,
    camera_movement: cameraMovement,
    lens,
    subject_action: beat,
    micro_actions: microActions,
    first_frame_prompt: firstFramePrompt,
    last_frame_prompt: lastFramePrompt,
    transition,
    video_prompt: [
      `${input.durationSeconds}s ${input.style} video`,
      `${shotSize}, ${cameraAngle}, ${lens}`,
      `${input.subject} in ${scene}`,
      cameraMovement,
      beat,
      `micro actions: ${microActions.join(", ")}`,
      `first frame: ${firstFramePrompt}`,
      `last frame: ${lastFramePrompt}`
    ].join(", "),
    negative_prompt: input.negative
  };
}

function splitTagValues(inputValues?: string[]) {
  return (
    inputValues
      ?.flatMap((value) => value.split(/[;；\n。.!?？]/g))
      .map((value) => value.trim())
      .filter(Boolean) ?? []
  );
}

function microActionsForShot(inputValues: string[] | undefined, index: number) {
  const fallback = [
    ["small eye movement", "controlled breathing"],
    ["brief glance", "subtle hand movement"],
    ["weight shift", "tiny pause"],
    ["tight breath", "focused stare"]
  ];
  const explicit = values(inputValues, fallback.flat());
  if (explicit.length <= 2) return explicit;
  return [pick(explicit, index * 2, "small eye movement"), pick(explicit, index * 2 + 1, "controlled breathing")];
}

function pick<T>(items: T[] | undefined, index: number, fallback: T) {
  if (!items || items.length === 0) return fallback;
  return items[index % items.length] ?? fallback;
}

function unique(valuesToDedupe: string[]) {
  return Array.from(new Set(valuesToDedupe));
}

function makeTitle(sourceText: string) {
  const normalized = sourceText.trim().replace(/\s+/g, " ");
  return normalized.length > 18 ? `${normalized.slice(0, 18)}...` : normalized || "短剧项目";
}

function inferGenre(sourceText: string) {
  const genres: string[] = [];
  if (/悬疑|案件|秘密|真相/.test(sourceText)) genres.push("悬疑");
  if (/爱情|婚|前任|心动/.test(sourceText)) genres.push("情感");
  if (/复仇|背叛|逆袭/.test(sourceText)) genres.push("逆袭");
  if (/科幻|未来|系统|穿越/.test(sourceText)) genres.push("科幻");
  return genres.length > 0 ? genres : ["剧情"];
}

function inferConflict(sourceText: string) {
  if (/复仇/.test(sourceText)) return "复仇计划与身份暴露风险";
  if (/背叛/.test(sourceText)) return "亲密关系中的背叛与反击";
  if (/秘密|真相/.test(sourceText)) return "隐藏真相被逐步揭开";
  if (/穿越|系统/.test(sourceText)) return "异常规则改变现实选择";
  return "核心冲突";
}

function inferScenes(sourceText: string) {
  const scenes: string[] = [];
  if (/医院/.test(sourceText)) scenes.push("医院走廊");
  if (/公司|办公室/.test(sourceText)) scenes.push("办公室");
  if (/家|客厅/.test(sourceText)) scenes.push("家中客厅");
  if (/雨|街/.test(sourceText)) scenes.push("雨夜街道");
  return scenes.length > 0 ? scenes : ["主要场景"];
}

function summarizeSource(sourceText: string) {
  const normalized = sourceText.trim().replace(/\s+/g, " ");
  if (normalized.length <= 120) return normalized;
  return `${normalized.slice(0, 120)}...`;
}

function inferDramaCharacters(sourceText: string, protagonist: string, conflict: string) {
  const characters = [
    {
      character_id: "char_01",
      name: protagonist,
      role: "protagonist",
      visual_description: inferCharacterVisual(sourceText, protagonist),
      motivation: `解决${conflict}，并在反转中夺回主动权。`,
      arc: "从被动承受信息差，到主动利用线索推动局面反转。",
      relationships: ["与对手或秘密持有者形成持续信息差"],
      consistency_notes: ["服装、发型、关键道具和情绪底色需跨集保持一致。"]
    }
  ];

  if (/老板|总裁|医生|警察|丈夫|妻子|前任|闺蜜|反派|凶手/.test(sourceText)) {
    characters.push({
      character_id: "char_02",
      name: inferBetween(sourceText, ["老板", "总裁", "医生", "警察", "丈夫", "妻子", "前任", "闺蜜", "反派", "凶手"]) ?? "关键对手",
      role: "antagonist",
      visual_description: "外表克制、眼神带压迫感，出场时与主角形成清晰视觉对位。",
      motivation: "隐藏关键事实或阻止主角接近真相。",
      arc: "逐步暴露动机，并在关键节点被主角反制。",
      relationships: ["与主角存在利益冲突或情感旧账"],
      consistency_notes: ["出场气质、站位压迫感和标志性配饰保持一致。"]
    });
  }

  if (/母亲|父亲|孩子|妹妹|哥哥|朋友|助理/.test(sourceText)) {
    characters.push({
      character_id: `char_${String(characters.length + 1).padStart(2, "0")}`,
      name: inferBetween(sourceText, ["母亲", "父亲", "孩子", "妹妹", "哥哥", "朋友", "助理"]) ?? "关键关系人",
      role: "supporting",
      visual_description: "与主角关系明确，服装和动作设计服务于情绪推动。",
      motivation: "提供线索、压力或情感代价。",
      arc: "在关键集数推动主角做出选择。",
      relationships: ["与主角有强情感连接"],
      consistency_notes: ["与主角的距离、称呼和情绪关系需前后一致。"]
    });
  }

  return characters;
}

function inferCharacterVisual(sourceText: string, protagonist: string) {
  const details: string[] = [protagonist];
  if (/雨/.test(sourceText)) details.push("雨水打湿的外套");
  if (/医院/.test(sourceText)) details.push("冷白环境光下的疲惫神情");
  if (/公司|办公室/.test(sourceText)) details.push("都市通勤装，神情克制");
  if (/复仇|背叛|秘密|真相/.test(sourceText)) details.push("眼神紧绷，压住情绪");
  return details.join("，") || "短剧主角，外观待用户确认";
}

function inferDramaScenes(sourceText: string) {
  const props = inferProps(sourceText).slice(0, 3);
  return inferScenes(sourceText).map((name, index) => ({
    scene_id: `scene_${String(index + 1).padStart(2, "0")}`,
    name,
    location: name,
    visual_style: "短剧可拍摄场景，空间关系清楚，便于连续镜头调度。",
    lighting: /雨|夜/.test(`${name} ${sourceText}`) ? "湿冷夜景动机光" : "高对比短剧动机光",
    recurring_props: props,
    continuity_notes: ["保持空间方向、门窗/桌椅/道具位置连续。"]
  }));
}

function inferStoryBeats(sourceText: string, episodeCount: number, conflict: string) {
  const candidates = sourceText
    .split(/[。！？!?；;\n]/g)
    .map((item) => item.trim())
    .filter((item) => item.length >= 4)
    .slice(0, episodeCount);
  const fallback = [
    `主角被${conflict}卷入，开场出现强钩子。`,
    "主角发现第一条关键线索，但代价随即出现。",
    "对手制造阻碍，主角被迫做出选择。",
    "隐藏关系浮出水面，局势发生反转。",
    "主角利用线索反击，结尾留下新的信息差。"
  ];
  return Array.from({ length: episodeCount }, (_, index) => candidates[index] ?? pick(fallback, index, conflict));
}

function buildEpisodeAction(protagonist: string, storyBeat: string) {
  return `${protagonist}围绕“${storyBeat}”推进调查或对抗，通过动作、眼神和关键道具完成短剧节奏。`;
}

function buildDialogueBeats(protagonist: string, index: number, conflict: string) {
  if (index === 0) {
    return [`${protagonist}：这件事不对。`, `对手：你最好别继续查。`];
  }
  return [`${protagonist}：我已经知道你藏了什么。`, `对手：你以为这就是全部真相？`, `围绕${conflict}继续制造信息差。`];
}

function inferProps(sourceText: string) {
  const props: string[] = [];
  if (/手机|电话/.test(sourceText)) props.push("旧手机");
  if (/信|纸条|合同/.test(sourceText)) props.push("信件/文件");
  if (/医院|病历|诊断/.test(sourceText)) props.push("病历单");
  if (/钥匙|门/.test(sourceText)) props.push("钥匙");
  if (/照片|相册/.test(sourceText)) props.push("旧照片");
  if (/戒指|婚/.test(sourceText)) props.push("戒指");
  return props.length > 0 ? unique(props) : ["关键线索道具"];
}

function inferBetween(sourceText: string, markers: string[]) {
  for (const marker of markers) {
    const index = sourceText.indexOf(marker);
    if (index >= 0) {
      return sourceText.slice(index, index + 12).replace(/[，。,.]/g, "").trim();
    }
  }
  return undefined;
}
