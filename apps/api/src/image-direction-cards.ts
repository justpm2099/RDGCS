import type { ImagePromptSpec, TagSet } from "@rdgcs/core";
import { compileImagePrompt } from "./prompt-compiler";

export interface ImageDirectionCard {
  cardId: string;
  index: number;
  title: string;
  summary: string;
  dimensions: Record<string, string>;
  tags: TagSet["tags"];
  prompt: ImagePromptSpec;
}

export function buildImageDirectionCards(input: {
  rawInput: string;
  targetProvider: string;
  targetModel: string;
  count?: number;
}): ImageDirectionCard[] {
  const count = Math.min(16, Math.max(1, input.count ?? 16));
  return baseDirections.slice(0, count).map((direction, index) => {
    const cardId = `D${String(index + 1).padStart(2, "0")}`;
    const tags = buildTags(input.rawInput, direction, cardId);
    const prompt = compileImagePrompt({
      tags,
      targetProvider: input.targetProvider,
      targetModel: input.targetModel
    });
    return {
      cardId,
      index: index + 1,
      title: `${cardId} ${direction.title}`,
      summary: direction.summary,
      dimensions: {
        age: direction.age,
        bodyType: direction.bodyType,
        hair: direction.hair,
        expression: direction.expression,
        posture: direction.posture,
        wardrobe: direction.wardrobe,
        scene: direction.scene,
        style: direction.style
      },
      tags,
      prompt
    };
  });
}

type DirectionSeed = {
  title: string;
  summary: string;
  age: string;
  bodyType: string;
  hair: string;
  expression: string;
  posture: string;
  wardrobe: string;
  scene: string;
  style: string;
  lighting: string;
  mood: string;
};

const baseDirections: DirectionSeed[] = [
  {
    title: "温柔日常",
    summary: "偏生活感，亲和、自然、克制。",
    age: "28-32岁成熟女性",
    bodyType: "自然匀称",
    hair: "柔顺锁骨发",
    expression: "温和浅笑",
    posture: "侧身回望",
    wardrobe: "针织开衫与长裙",
    scene: "清晨窗边家居空间",
    style: "写实生活摄影",
    lighting: "柔和晨光",
    mood: "温柔、安定"
  },
  {
    title: "都市自信",
    summary: "偏职场与都市气质，清醒、有掌控感。",
    age: "32-36岁成熟女性",
    bodyType: "高挑利落",
    hair: "低盘发",
    expression: "自信微笑",
    posture: "站姿挺拔",
    wardrobe: "米色西装与丝质衬衫",
    scene: "城市玻璃建筑内",
    style: "高级商业人像",
    lighting: "冷暖混合侧光",
    mood: "自信、优雅"
  },
  {
    title: "文艺松弛",
    summary: "偏书店、咖啡、轻文艺，神韵松弛。",
    age: "30-34岁成熟女性",
    bodyType: "纤细自然",
    hair: "微卷长发",
    expression: "若有所思",
    posture: "倚靠书桌",
    wardrobe: "亚麻衬衫与半裙",
    scene: "独立书店或咖啡馆",
    style: "胶片感人像",
    lighting: "窗边漫射光",
    mood: "松弛、知性"
  },
  {
    title: "复古风韵",
    summary: "偏旧时光审美，风韵来自妆发、服装和姿态。",
    age: "35-40岁成熟女性",
    bodyType: "丰盈但端庄",
    hair: "复古波浪卷",
    expression: "含蓄凝视",
    posture: "坐姿优雅",
    wardrobe: "复古连衣裙",
    scene: "老式公寓客厅",
    style: "复古电影剧照",
    lighting: "暖色台灯与窗光",
    mood: "怀旧、含蓄"
  },
  {
    title: "清冷疏离",
    summary: "偏距离感和高级感，风情不是热烈而是冷调。",
    age: "29-35岁成熟女性",
    bodyType: "修长清瘦",
    hair: "黑色直发",
    expression: "平静凝视",
    posture: "半侧脸静立",
    wardrobe: "黑色长大衣",
    scene: "雨后城市街角",
    style: "冷调电影摄影",
    lighting: "霓虹反射光",
    mood: "清冷、克制"
  },
  {
    title: "明艳社交",
    summary: "偏活动场景，明亮、外向、吸引视线。",
    age: "30-38岁成熟女性",
    bodyType: "健康曲线",
    hair: "蓬松大波浪",
    expression: "明朗笑容",
    posture: "举杯转身",
    wardrobe: "优雅晚宴裙装",
    scene: "城市露台晚宴",
    style: "时尚杂志摄影",
    lighting: "暖色派对光",
    mood: "明艳、从容"
  },
  {
    title: "东方雅致",
    summary: "偏东方审美和含蓄气韵，重材质与留白。",
    age: "34-42岁成熟女性",
    bodyType: "端庄匀称",
    hair: "低发髻",
    expression: "含笑不语",
    posture: "执杯侧坐",
    wardrobe: "改良旗袍或丝质上衣",
    scene: "茶室与木质屏风",
    style: "东方美学人像",
    lighting: "柔和顶侧光",
    mood: "雅致、含蓄"
  },
  {
    title: "轻熟甜感",
    summary: "偏亲近和甜美，但保持成人成熟感。",
    age: "28-33岁成熟女性",
    bodyType: "小巧匀称",
    hair: "空气感中长发",
    expression: "亲切笑眼",
    posture: "微微前倾",
    wardrobe: "浅色毛衣与半裙",
    scene: "花店门口",
    style: "清新生活人像",
    lighting: "明亮自然光",
    mood: "亲近、明快"
  },
  {
    title: "独立旅行",
    summary: "偏自由感和故事感，风情来自经历与状态。",
    age: "32-39岁成熟女性",
    bodyType: "自然健康",
    hair: "随性束发",
    expression: "远望微笑",
    posture: "扶帽回头",
    wardrobe: "风衣与旅行包",
    scene: "海边小镇街道",
    style: "旅行纪实摄影",
    lighting: "午后斜阳",
    mood: "自由、开阔"
  },
  {
    title: "艺术家气质",
    summary: "偏创作职业感，神韵来自专注与审美。",
    age: "31-40岁成熟女性",
    bodyType: "自然松弛",
    hair: "随性短发",
    expression: "专注沉思",
    posture: "手持画笔回眸",
    wardrobe: "宽松衬衫与围裙",
    scene: "画室",
    style: "艺术家肖像",
    lighting: "天窗自然光",
    mood: "专注、灵动"
  },
  {
    title: "法式慵懒",
    summary: "偏慵懒和轻熟时装，不走露骨路线。",
    age: "30-36岁成熟女性",
    bodyType: "修长自然",
    hair: "凌乱微卷发",
    expression: "漫不经心的笑",
    posture: "倚窗坐姿",
    wardrobe: "白衬衫与高腰长裤",
    scene: "阳台与城市屋顶",
    style: "法式时装人像",
    lighting: "午后暖光",
    mood: "慵懒、自在"
  },
  {
    title: "新中式端雅",
    summary: "偏端庄、贵气和现代东方融合。",
    age: "35-43岁成熟女性",
    bodyType: "端正丰润",
    hair: "光洁盘发",
    expression: "沉静浅笑",
    posture: "站在屏风前",
    wardrobe: "新中式长裙",
    scene: "现代中式宅院",
    style: "高端东方时装摄影",
    lighting: "柔暖室内光",
    mood: "端雅、贵气"
  },
  {
    title: "电影叙事",
    summary: "偏剧情一瞬间，人物像有未说出口的故事。",
    age: "33-41岁成熟女性",
    bodyType: "真实自然",
    hair: "肩上微卷发",
    expression: "复杂微表情",
    posture: "回头停步",
    wardrobe: "深色连衣裙与外套",
    scene: "夜晚旅馆走廊",
    style: "电影剧照",
    lighting: "低调电影光",
    mood: "故事感、克制张力"
  },
  {
    title: "温暖母性",
    summary: "偏成熟关怀与生活温度，不强调性感。",
    age: "34-42岁成熟女性",
    bodyType: "柔和自然",
    hair: "低马尾",
    expression: "温暖注视",
    posture: "整理花束",
    wardrobe: "柔色针织衫",
    scene: "厨房或餐桌旁",
    style: "温暖家庭生活摄影",
    lighting: "暖色室内自然光",
    mood: "温暖、安心"
  },
  {
    title: "运动活力",
    summary: "偏健康和活力，风情来自体态与自律感。",
    age: "29-37岁成熟女性",
    bodyType: "健康紧致",
    hair: "高马尾",
    expression: "轻松自信",
    posture: "运动后擦汗微笑",
    wardrobe: "简洁运动外套",
    scene: "清晨公园步道",
    style: "健康生活方式摄影",
    lighting: "清晨逆光",
    mood: "活力、自信"
  },
  {
    title: "极简高级",
    summary: "偏留白和造型，风情来自克制的轮廓与眼神。",
    age: "32-40岁成熟女性",
    bodyType: "修长匀称",
    hair: "利落短发",
    expression: "镇定直视",
    posture: "极简站姿",
    wardrobe: "黑白极简套装",
    scene: "纯色摄影棚",
    style: "极简高级人像",
    lighting: "大面积柔光",
    mood: "高级、冷静"
  }
];

function buildTags(rawInput: string, direction: DirectionSeed, cardId: string): TagSet["tags"] {
  return {
    subject: [
      "adult mature woman, clearly over 25 years old",
      direction.age,
      direction.bodyType,
      "single person portrait",
      `semantic source: ${rawInput}`
    ],
    style: [direction.style, "tasteful mature portrait", "non-explicit aesthetic expression"],
    composition: [direction.posture, "clear focal subject", "portrait composition", `direction card ${cardId}`],
    lighting: [direction.lighting],
    mood: [direction.mood, direction.summary],
    scene: [direction.scene],
    camera: ["professional portrait lens", "natural perspective", "sharp eyes"],
    details: [direction.hair, direction.expression, direction.wardrobe, "refined fabric texture", "natural skin texture"],
    usage: ["16 direction card visual selection", "semantic dimension exploration"],
    negative: [
      "minor or teenage appearance",
      "nudity",
      "explicit sexual content",
      "pornographic pose",
      "vulgar expression",
      "demeaning caricature",
      "readable text",
      "watermark",
      "logo"
    ],
    aspect_ratio: ["1:1"]
  };
}
