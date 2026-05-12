const http = require("http");
const https = require("https");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const PORT = process.env.PORT || 3000;
const ROOT_DIR = __dirname;
const PUBLIC_DIR = path.join(ROOT_DIR, "public");
const IS_VERCEL = Boolean(process.env.VERCEL);
const runtimeState = globalThis.__GYMPLAN_ESPRESSO_STATE__ || {
  files: new Map()
};
globalThis.__GYMPLAN_ESPRESSO_STATE__ = runtimeState;

const FILES = {
  profile: path.join(ROOT_DIR, "user_profile_seed.json"),
  exercises: path.join(ROOT_DIR, "exercise_library_seed.json"),
  rules: path.join(ROOT_DIR, "adjustment_rules.json"),
  logs: path.join(ROOT_DIR, "sample_workout_logs.json"),
  barkConfig: path.join(ROOT_DIR, "bark_config.json")
};

const reminders = [];
const reminderTimers = new Map();

const TARGET_ALIASES = {
  臀腿: ["臀腿", "练腿", "练臀", "臀部", "腿部", "下肢", "臀", "腿"],
  背薄: ["背薄", "练背", "背部", "美背", "薄背", "上背", "背"],
  肩颈: ["肩颈", "练肩", "肩部", "颈部", "肩背", "肩"],
  核心: ["核心", "腰腹", "腹部", "马甲线", "腹肌", "腹"],
  体态改善: ["体态改善", "改善体态", "体态", "圆肩", "久坐", "肩胛"]
};

const TYPE_PRIORITY = {
  activation: 1,
  main_lift: 2,
  accessory: 3,
  unilateral: 4,
  core: 5,
  mobility: 6,
  stretch: 7
};

const NEGATIVE_KEYWORDS = ["痛", "刺痛", "麻", "放射痛", "腰酸", "代偿", "卡", "紧张"];
const MINOR_COMPENSATION_KEYWORDS = ["腰酸", "代偿", "发力弱", "不均", "右边明显", "左边弱", "耸肩", "有点酸"];
const HEAVY_KEYWORDS = ["太重", "做不完", "撑不住", "变形", "后面撑不住", "吃力"];
const STABLE_KEYWORDS = ["正常", "稳定", "刚好", "没问题", "顺畅", "偏轻", "轻松"];
const RED_FLAG_KEYWORDS = ["刺痛", "麻", "放射痛", "越来越痛", "明显疼痛"];

const TEXT_REPLACEMENTS = [
  ["鑷€鑵?", "臀腿"],
  ["鑳岃杽", "背薄"],
  ["鑲╅", "肩颈"],
  ["鏍稿績", "核心"],
  ["浣撴€佹敼鍠?", "体态改善"],
  ["鍗曡吙鑷€妗?", "单腿臀桥"],
  ["鑷€鎺?", "臀推"],
  ["鑵夸妇", "腿举"],
  ["鍧愬Э楂嬪灞?", "坐姿髋外展"],
  ["楂嬪眻鑲屾媺浼?", "髋屈肌拉伸"],
  ["鑲╄儧婵€娲?", "肩胛激活"],
  ["楂樹綅涓嬫媺", "高位下拉"],
  ["鍧愬Э鍒掕埞", "坐姿划船"],
  ["闈㈡媺", "面拉"],
  ["鑳稿皬鑲?鏂滄柟鑲屾斁鏉?", "胸小肌/斜方肌放松"],
  ["鑲╅绋冲畾婵€娲?", "肩颈稳定激活"],
  ["鍣ㄦ鎺ㄨ偐", "器械推肩"],
  ["渚у钩涓?", "侧平举"],
  ["涓婃枩鏂硅倢鏀炬澗", "上斜方肌放松"],
  ["姝昏櫕", "死虫"],
  ["缁崇储鍗疯吂", "绳索卷腹"],
  ["鎮瀭鎶啙", "悬垂抬膝"],
  ["鑵瑰紡鍛煎惛鏀炬澗", "腹式呼吸放松"],
  ["寮瑰姏甯︽媺寮€", "弹力带拉开"],
  ["鑳告墭鍒掕埞", "胸托划船"],
  ["澧欐粦", "墙滑"],
  ["鑳告浼稿睍", "胸椎伸展"],
  ["铓屽紡寮€鍚?", "蚌式开合"],
  ["寮瑰姏甯︿晶璧?", "弹力带侧走"],
  ["鍣ㄦ鑷€鎺?", "器械臀推"],
  ["鑷€妗?", "臀桥"],
  ["缁崇储鍚庤涪鑵?", "绳索后踢腿"],
  ["绠卞紡娣辫共", "箱式深蹲"],
  ["楂樿剼鏉繁韫?", "高脚杯深蹲"],
  ["楦藉瓙寮忔媺浼?", "鸽子式拉伸"],
  ["澧欏ぉ浣?", "墙天使"],
  ["鍙嶅悜椋為笩", "反向飞鸟"],
  ["寮瑰姏甯﹀鏃?", "弹力带外旋"],
  ["鍧愬Э鍝戦搩鎺ㄨ偐", "坐姿哑铃推肩"],
  ["缁崇储渚у钩涓?", "绳索侧平举"],
  ["楦熺嫍", "鸟狗"],
  ["鍣ㄦ鍗疯吂", "器械卷腹"],
  ["浠板崸鎶吙", "仰卧抬腿"],
  ["濠村効寮忓懠鍚?", "婴儿式呼吸"],
  ["宸﹀彸涓嶅钩琛?", "左右不平衡"],
  ["楠ㄧ泦鍓嶅€?", "骨盆前倾"],
  ["宸﹁偐鑳涘彈闄?", "左肩胛受限"],
  ["棰堟涓嶉€?", "颈椎不适"],
  ["濉戝舰", "塑形"],
  ["鍑忓皯浠ｅ伩", "减少代偿"],
  ["鏈変竴瀹氳缁冨熀纭€锛岀啛鎮夊父瑙佸仴韬埧鍣ㄦ锛屼絾璁粌瀹夋帓涓嶇郴缁熴€?", "有一定训练基础，熟悉常见健身房器械，但训练安排不系统。"],
  ["璁粌涓粡甯告劅瑙夊彸渚ф洿瀹规槗鍙戝姏锛屽乏渚у彂鍔涙劅杈冨急銆?", "训练中经常感觉右侧更容易发力，左侧发力感较弱。"],
  ["鍋氳噣鑵胯缁冩椂瀹规槗鑵伴儴鍙備笌锛岄珛浼稿姩浣滈渶瑕佹帶鍒跺己搴︺€?", "做臀腿训练时容易腰部参与，髋伸动作需要控制强度。"],
  ["鑳岄儴璁粌鏃跺乏渚ц偐鑳涙椿鍔ㄤ笉椤猴紝閮ㄥ垎涓嬫媺鍜屽垝鑸瑰姩浣滃鏄撳崱銆?", "背部训练时左侧肩胛活动不顺，部分下拉和划船动作容易卡。"],
  ["鑲╅鍖哄煙瀹规槗绱у紶锛屼笉閫傚悎杩囧鑰歌偐鎴栭珮鍘嬪姏鑲╀笂鍔ㄤ綔銆?", "肩颈区域容易紧张，不适合过多耸肩或高压力肩上动作。"],
  ["鍔ㄤ綔璐ㄩ噺浼樺厛", "动作质量优先"],
  ["涓嶇洸鐩拷姹傚ぇ閲嶉噺", "不盲目追求大重量"],
  ["鍑虹幇鐤肩棝鏃跺仠姝㈡垨闄嶄綆寮哄害", "出现疼痛时停止或降低强度"],
  ["璁粌璁″垝浼樺厛鑰冭檻韬綋闄愬埗", "训练计划优先考虑身体限制"],
  ["鍔ㄤ綔璐ㄩ噺浼樺厛浜庨噸閲?", "动作质量优先于重量"],
  ["鏈変笉閫傚厛闄嶅己搴?", "有不适先降强度"],
  ["璁粌璁″垝闇€瑕佷繚鐣欐縺娲诲拰杈呭姪鍔ㄤ綔", "训练计划需要保留激活和辅助动作"],
  ["鍙插瘑鏂満", "史密斯机"],
  ["鏉犻搩", "杠铃"],
  ["鍝戦搩", "哑铃"],
  ["缁崇储鏈?", "绳索机"],
  ["鑵夸妇鏈?", "腿举机"],
  ["楂嬪灞曟満", "髋外展机"],
  ["鐩存帴銆佸叿浣撱€佷笉鐏岄浮姹わ紝浼樺厛缁欒皟鏁村缓璁€?", "直接、具体、不灌鸡汤，优先给调整建议。"],
  ["鏁翠綋瀹屾垚锛屼絾鑷€鎺ㄥ悗涓ょ粍鑵版湁鐐归吀锛屽乏渚у彂鍔涙瘮涓婃濂戒竴鐐广€?", "整体完成，但臀推后两组腰有点酸，左侧发力比上次好一点。"],
  ["宸︿晶姣斿彸渚у悆鍔涳紝浣嗚兘鎵惧埌鍙戝姏銆?", "左侧比右侧吃力，但能找到发力。"],
  ["鍓嶄袱缁勬甯革紝鍚庝袱缁勮叞鏈夌偣閰革紝宸︿晶姣斾笂娆″ソ涓€鐐广€?", "前两组正常，后两组腰有点酸，左侧比上次好一点。"],
  ["姝ｅ父锛屾病鏈夋槑鏄句笉閫傘€?", "正常，没有明显不适。"],
  ["楂樹綅涓嬫媺宸︿晶鑲╄儧鏈夌偣鍗★紝闈㈡媺姝ｅ父銆?", "高位下拉左侧肩胛有点卡，面拉正常。"],
  ["鍋氬畬涔嬪悗鑲╄儧椤轰竴鐐广€?", "做完之后肩胛顺一点。"],
  ["宸﹁偐鑳涙湁鐐瑰崱锛屼笉澶兂鍔犻噸銆?", "左肩胛有点卡，不太想加重。"],
  ["姝ｅ父銆?", "正常。"],
  ["宸︿晶婵€娲讳笉瓒充絾鏈夋敼鍠勩€?", "左侧激活不足但有改善。"],
  ["鍙畬鎴愪絾浠嶆湁杞诲井鑵伴儴浠ｅ伩锛屼笉閫傚悎鍔犻噸銆?", "可完成但仍有轻微腰部代偿，不适合加重。"],
  ["鍔ㄤ綔琛ㄧ幇绋冲畾銆?", "动作表现稳定。"],
  ["涓嬫鑷€鑵挎棩缁х画淇濈暀銆?", "下次臀腿日继续保留。"],
  ["涓嬫缁存寔 35kg锛岀户缁繚鐣欏乏渚ф縺娲伙紝蹇呰鏃跺噺灏戞渶鍚庝竴缁勫己搴︺€?", "下次维持 35kg，继续保留左侧激活，必要时减少最后一组强度。"],
  ["涓嬫鍙淮鎸佹垨灏忓箙鍔犻噸 2.5-5kg銆?", "下次可维持或小幅加重 2.5-5kg。"],
  ["婵€娲绘湁鏁堛€?", "激活有效。"],
  ["瀹屾垚浣嗚偐鑳涘彈闄愭槑鏄撅紝鏆備笉鍔犻噸銆?", "完成但肩胛受限明显，暂不加重。"],
  ["涓嬫鑳岄儴鏃ョ户缁繚鐣欍€?", "下次背部日继续保留。"],
  ["涓嬫缁存寔閲嶉噺锛屼紭鍏堣偐鑳涙縺娲汇€?", "下次维持重量，优先肩胛激活。"],
  ["涓嬫鍙淮鎸佹垨灏忓箙鍔犻噺銆?", "下次可维持或小幅加量。"]
];

function normalizeText(value) {
  if (typeof value !== "string") return value;
  let output = value;
  for (const [raw, clean] of TEXT_REPLACEMENTS) {
    output = output.split(raw).join(clean);
  }
  return output;
}

function deepNormalize(value) {
  if (typeof value === "string") return normalizeText(value);
  if (Array.isArray(value)) return value.map((item) => deepNormalize(item));
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, deepNormalize(item)]));
  }
  return value;
}

function readJson(filePath) {
  if (runtimeState.files.has(filePath)) {
    return JSON.parse(JSON.stringify(runtimeState.files.get(filePath)));
  }
  return JSON.parse(fs.readFileSync(filePath, "utf8"));
}

function writeJson(filePath, value) {
  if (IS_VERCEL) {
    runtimeState.files.set(filePath, JSON.parse(JSON.stringify(value)));
    return;
  }
  fs.writeFileSync(filePath, JSON.stringify(value, null, 2), "utf8");
}

function loadSeeds() {
  return {
    profile: deepNormalize(readJson(FILES.profile)),
    exercises: deepNormalize(readJson(FILES.exercises)),
    rules: deepNormalize(readJson(FILES.rules)),
    logs: deepNormalize(readJson(FILES.logs)),
    barkConfig: readJson(FILES.barkConfig)
  };
}

function sendJson(res, statusCode, payload) {
  res.writeHead(statusCode, { "Content-Type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(payload));
}

function requestJson(targetUrl, payload) {
  return new Promise((resolve, reject) => {
    const urlObject = new URL(targetUrl);
    const body = JSON.stringify(payload);
    const request = https.request(
      {
        protocol: urlObject.protocol,
        hostname: urlObject.hostname,
        port: urlObject.port || 443,
        path: `${urlObject.pathname}${urlObject.search}`,
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Content-Length": Buffer.byteLength(body)
        }
      },
      (response) => {
        let data = "";
        response.on("data", (chunk) => {
          data += chunk;
        });
        response.on("end", () => {
          const statusCode = response.statusCode || 500;
          if (statusCode < 200 || statusCode >= 300) {
            reject(new Error(`Bark 接口返回状态码 ${statusCode}`));
            return;
          }
          try {
            resolve(data ? JSON.parse(data) : {});
          } catch (error) {
            resolve({ raw: data });
          }
        });
      }
    );

    request.on("error", (error) => reject(error));
    request.write(body);
    request.end();
  });
}

function serveStaticFile(res, filePath) {
  const ext = path.extname(filePath).toLowerCase();
  const contentTypes = {
    ".html": "text/html; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".js": "application/javascript; charset=utf-8",
    ".json": "application/json; charset=utf-8"
  };

  fs.readFile(filePath, (error, data) => {
    if (error) {
      res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
      res.end("Not found");
      return;
    }

    res.writeHead(200, { "Content-Type": contentTypes[ext] || "text/plain; charset=utf-8" });
    res.end(data);
  });
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let body = "";
    req.on("data", (chunk) => {
      body += chunk;
      if (body.length > 1_000_000) {
        reject(new Error("Request body too large"));
      }
    });
    req.on("end", () => {
      if (!body) {
        resolve({});
        return;
      }
      try {
        resolve(JSON.parse(body));
      } catch (error) {
        reject(new Error("Invalid JSON body"));
      }
    });
  });
}

function normalizeChineseText(text) {
  return String(text || "")
    .replaceAll("一个半小时", "90分钟")
    .replaceAll("半小时", "30分钟")
    .replaceAll("一个小时半", "90分钟")
    .replaceAll("两个小时", "120分钟")
    .replaceAll("一个小时", "60分钟")
    .replaceAll("俩小时", "120分钟");
}

function chineseNumberToArabic(input) {
  const digitMap = {
    零: 0,
    一: 1,
    二: 2,
    两: 2,
    三: 3,
    四: 4,
    五: 5,
    六: 6,
    七: 7,
    八: 8,
    九: 9
  };

  if (!input) return NaN;
  if (/^\d+$/.test(input)) return Number(input);
  if (input === "十") return 10;
  if (input.includes("十")) {
    const [tensRaw, onesRaw] = input.split("十");
    const tens = tensRaw ? digitMap[tensRaw] : 1;
    const ones = onesRaw ? digitMap[onesRaw] : 0;
    return tens * 10 + ones;
  }
  return digitMap[input];
}

function parseDurationMinutes(query) {
  const normalized = normalizeChineseText(query);
  const minuteMatch = normalized.match(/(\d{1,3})\s*分钟/);
  if (minuteMatch) return Number(minuteMatch[1]);

  const chineseMinuteMatch = normalized.match(/([零一二两三四五六七八九十]{1,3})\s*分钟/);
  if (chineseMinuteMatch) return chineseNumberToArabic(chineseMinuteMatch[1]);

  const hourMatch = normalized.match(/(\d{1,2})\s*小时/);
  if (hourMatch) return Number(hourMatch[1]) * 60;

  return null;
}

function parseTargetArea(query) {
  const normalized = normalizeChineseText(query);
  for (const [targetArea, aliases] of Object.entries(TARGET_ALIASES)) {
    if (aliases.some((alias) => normalized.includes(alias))) {
      return targetArea;
    }
  }
  return null;
}

function adjustHoursByTimeContext(query, hours) {
  let adjusted = hours;
  if (/晚上|下午|傍晚/.test(query) && adjusted < 12) adjusted += 12;
  if (/中午/.test(query) && adjusted >= 1 && adjusted <= 7) adjusted += 12;
  if (/凌晨/.test(query) && adjusted === 12) adjusted = 0;
  return adjusted % 24;
}

function formatTime(hours, minutes) {
  if (Number.isNaN(hours) || Number.isNaN(minutes)) return null;
  if (hours < 0 || hours > 23 || minutes < 0 || minutes > 59) return null;
  return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}`;
}

function parseTime(query) {
  const colonMatch = query.match(/(\d{1,2})\s*[:：]\s*(\d{1,2})/);
  if (colonMatch) {
    const minutes = Number(colonMatch[2]);
    const hours = adjustHoursByTimeContext(query, Number(colonMatch[1]));
    return formatTime(hours, minutes);
  }

  const chineseTimePattern = /(?:今天|今晚|今早|明早|明天|下午|晚上|早上|中午|凌晨|傍晚)?\s*([零一二两三四五六七八九十\d]{1,3})\s*点\s*(半|([零一二两三四五六七八九十\d]{1,2})\s*分?)?/;
  const match = query.match(chineseTimePattern);
  if (!match) return null;

  let hours = chineseNumberToArabic(match[1]);
  const minuteToken = match[2];
  let minutes = 0;
  if (minuteToken) {
    minutes = minuteToken === "半" ? 30 : chineseNumberToArabic(match[3]);
  }

  hours = adjustHoursByTimeContext(query, hours);
  return formatTime(hours, minutes);
}

function computeReminderTime(startTime) {
  if (!startTime) return null;
  const [hours, minutes] = startTime.split(":").map(Number);
  const total = hours * 60 + minutes - 30;
  const normalized = (total + 24 * 60) % (24 * 60);
  return formatTime(Math.floor(normalized / 60), normalized % 60);
}

function computeDelayUntil(reminderTime) {
  const [hours, minutes] = reminderTime.split(":").map(Number);
  const now = new Date();
  const target = new Date(now);
  target.setHours(hours, minutes, 0, 0);
  if (target.getTime() <= now.getTime()) {
    target.setDate(target.getDate() + 1);
  }
  return target.getTime() - now.getTime();
}

function parseTrainingQuery(query) {
  const duration = parseDurationMinutes(query);
  const targetArea = parseTargetArea(query);
  const startTime = parseTime(query);
  const missingFields = [];
  if (!duration) missingFields.push("duration_minutes");
  if (!targetArea) missingFields.push("target_area");
  if (!startTime) missingFields.push("start_time");
  return {
    duration_minutes: duration,
    target_area: targetArea,
    start_time: startTime,
    missing_fields: missingFields
  };
}

function listRecentSessions(logs, targetArea) {
  return logs
    .filter((session) => session.target_area === targetArea)
    .sort((a, b) => new Date(b.date) - new Date(a.date));
}

function flattenExerciseLogs(sessions) {
  return sessions.flatMap((session) =>
    (session.exercise_logs || []).map((log) => ({
      ...log,
      date: session.date,
      session_feedback: session.session_feedback || "",
      target_area: session.target_area
    }))
  );
}

function getLatestExerciseLog(logs, exerciseId) {
  return logs.find((item) => item.exercise_id === exerciseId) || null;
}

function countRecentDiscomfort(logs, exerciseId) {
  return logs.filter((item) => item.exercise_id === exerciseId && hasNegativeFeedback(item.feedback || "")).length;
}

function hasKeyword(text, keywords) {
  return keywords.some((keyword) => String(text || "").includes(keyword));
}

function hasNegativeFeedback(text) {
  const normalized = String(text || "");
  if (/没有明显不适|无不适|没不适|没有不适/.test(normalized)) {
    return false;
  }
  return hasKeyword(normalized, [...NEGATIVE_KEYWORDS, "不适"]);
}

function parseWeightValue(weightText) {
  if (!weightText) return null;
  const match = String(weightText).match(/(\d+(\.\d+)?)/);
  return match ? Number(match[1]) : null;
}

function formatWeight(value, fallback = "自重") {
  if (value === null || Number.isNaN(value)) return fallback;
  return `${Number(value.toFixed(1)).toString().replace(".0", "")}kg`;
}

function interpretFeedback(feedbackText) {
  const text = String(feedbackText || "");
  return {
    red_flag: hasKeyword(text, RED_FLAG_KEYWORDS),
    too_heavy: hasKeyword(text, HEAVY_KEYWORDS),
    stable: hasKeyword(text, STABLE_KEYWORDS),
    minor_compensation: hasKeyword(text, MINOR_COMPENSATION_KEYWORDS),
    left_weak: /左.*弱|左边.*弱|左侧.*弱|右边明显|右侧明显/.test(text),
    right_weak: /右.*弱|右边.*弱|右侧.*弱|左边明显|左侧明显/.test(text),
    compensation_area: text.includes("腰") ? "腰部参与" : text.includes("颈") ? "颈部紧张" : text.includes("肩") ? "肩部代偿" : null
  };
}

function applyWeightAdjustment(lastLog, interpretation) {
  const lastWeightValue = parseWeightValue(lastLog?.actual_weight || lastLog?.planned_weight);
  if (lastWeightValue === null) {
    return {
      suggested_weight: lastLog?.actual_weight || "自重",
      adjustment_type: "use_default",
      reason: "历史里没有明确重量，先按默认重量或器械轻重量开始。"
    };
  }

  if (interpretation.red_flag) {
    return {
      suggested_weight: formatWeight(lastWeightValue * 0.85),
      adjustment_type: "reduce",
      reason: "上次出现明显不适信号，这次先降重量并优先保证动作安全。"
    };
  }

  if (interpretation.too_heavy) {
    return {
      suggested_weight: formatWeight(lastWeightValue * 0.9),
      adjustment_type: "reduce",
      reason: "上次强度偏高，这次先降重约 10%。"
    };
  }

  if (interpretation.minor_compensation) {
    return {
      suggested_weight: formatWeight(lastWeightValue),
      adjustment_type: "maintain",
      reason: "上次有轻微代偿或发力不均，这次先维持重量，不急着加重。"
    };
  }

  if ((lastLog?.completed === true || lastLog?.completed === "完成") && interpretation.stable) {
    const increment = lastWeightValue >= 40 ? 5 : 2.5;
    return {
      suggested_weight: formatWeight(lastWeightValue + increment),
      adjustment_type: "increase",
      reason: "上次完成稳定，可以小幅递进。"
    };
  }

  return {
    suggested_weight: formatWeight(lastWeightValue),
    adjustment_type: "maintain",
    reason: "先沿用上次完成重量，观察当天状态。"
  };
}

function getExercisesForTarget(exercises, targetArea) {
  return exercises
    .filter((item) => item.target_area === targetArea)
    .sort((a, b) => {
      const priorityDiff = (TYPE_PRIORITY[a.exercise_type] || 99) - (TYPE_PRIORITY[b.exercise_type] || 99);
      if (priorityDiff !== 0) return priorityDiff;
      return (b.priority_score || 0) - (a.priority_score || 0);
    });
}

function buildTemplate(durationMinutes) {
  if (durationMinutes <= 15) return ["activation", "accessory", "mobility"];
  if (durationMinutes <= 30) return ["activation", "main_lift", "accessory", "mobility"];
  if (durationMinutes <= 45) return ["activation", "main_lift", "main_lift", "accessory", "mobility"];
  return ["activation", "main_lift", "main_lift", "accessory", "accessory", "mobility"];
}

function findExerciseByName(exercises, name) {
  return exercises.find((item) => item.name === name) || null;
}

function chooseActivationExercise(pool, profile, recentLogs) {
  if (profile.body_limits.some((item) => item.issue.includes("左右不平衡")) || recentLogs.some((item) => /左.*弱|右.*明显/.test(item.feedback || ""))) {
    return pool.find((item) => item.exercise_type === "activation" && item.name.includes("单腿")) || pool.find((item) => item.exercise_type === "activation");
  }
  return pool.find((item) => item.exercise_type === "activation");
}

function chooseMobilityExercise(pool, profile) {
  if (profile.body_limits.some((item) => item.issue.includes("骨盆前倾"))) {
    return pool.find((item) => item.name.includes("髋屈肌")) || pool.find((item) => item.exercise_type === "mobility");
  }
  if (profile.body_limits.some((item) => item.issue.includes("肩胛")) || profile.body_limits.some((item) => item.issue.includes("颈椎"))) {
    return pool.find((item) => item.name.includes("胸小肌")) || pool.find((item) => item.exercise_type === "mobility");
  }
  return pool.find((item) => item.exercise_type === "mobility");
}

function shouldReplaceExercise(exercise, recentLogs) {
  const sameExerciseLogs = recentLogs.filter((item) => item.exercise_id === exercise.exercise_id);
  const latest = sameExerciseLogs[0];
  const discomfortCount = countRecentDiscomfort(recentLogs, exercise.exercise_id);
  if (!latest) return { replace: false };
  if (hasKeyword(latest.feedback || "", RED_FLAG_KEYWORDS)) {
    return { replace: true, reason: "上次有明显疼痛信号，这次不建议继续原动作。" };
  }
  if (discomfortCount >= 2) {
    return { replace: true, reason: "该动作连续两次出现不适，先换成更稳定的替代动作。" };
  }
  return { replace: false };
}

function pickAlternativeExercise(exercises, exercise, pool, usedIds) {
  const candidates = (exercise.alternative_exercises || [])
    .map((name) => findExerciseByName(exercises, name))
    .filter(Boolean)
    .filter((item) => item.target_area === exercise.target_area)
    .filter((item) => !usedIds.has(item.exercise_id));

  if (candidates.length > 0) return candidates[0];
  return pool.find((item) => item.exercise_type !== "main_lift" && !usedIds.has(item.exercise_id)) || null;
}

function buildExerciseReason(exercise, latestLog, adjustment, profile) {
  const reasons = [];

  if (exercise.exercise_type === "activation") {
    if (profile.body_limits.some((item) => item.issue.includes("左右不平衡"))) {
      reasons.push("先把弱侧和稳定性唤醒，降低后续主动作代偿风险。");
    } else if (profile.body_limits.some((item) => item.issue.includes("肩胛"))) {
      reasons.push("先做肩胛激活，再进入主训练会更顺。");
    } else {
      reasons.push("先做短激活，让主训练更容易找到发力。");
    }
  }

  if (latestLog && adjustment?.reason) reasons.push(adjustment.reason);
  if (exercise.exercise_type === "mobility") reasons.push("训练后补上放松，降低敏感区域紧张感。");
  if (reasons.length === 0) reasons.push("按你的训练目标和可用时间保留这个动作。");

  return reasons.join("");
}

function deriveFocusFromItems(items) {
  const activation = items.find((item) => item.type === "activation");
  const main = items.find((item) => item.type === "main_lift");
  if (activation && main) return `${activation.name} + ${main.name}`;
  return main ? main.name : "动作质量优先";
}

function buildPlanReason(profile, targetArea, recentSessions, items) {
  const lastSession = recentSessions[0];
  const pieces = [];

  if (profile.body_limits.some((item) => item.issue.includes("左右不平衡")) && targetArea === "臀腿") {
    pieces.push("你有左右发力不平衡的限制，所以今天先安排弱侧激活。");
  }
  if (profile.body_limits.some((item) => item.issue.includes("骨盆前倾")) && targetArea === "臀腿") {
    pieces.push("考虑到骨盆前倾和腰部易代偿，主动作优先维持动作质量，不盲目加重。");
  }
  if (profile.body_limits.some((item) => item.issue.includes("肩胛")) && targetArea === "背薄") {
    pieces.push("你有左肩胛受限反馈，所以先做肩胛控制，再进入拉类动作。");
  }
  if (profile.body_limits.some((item) => item.issue.includes("颈椎")) && targetArea === "肩颈") {
    pieces.push("考虑颈椎敏感，今天避开高压力耸肩式安排，优先稳定和控制。");
  }
  if (lastSession?.session_feedback) {
    pieces.push(`上次${targetArea}训练反馈是“${lastSession.session_feedback}”，所以这次顺序和强度做了保守调整。`);
  }
  if (items.some((item) => item.adjustment_type === "reduce")) {
    pieces.push("这次有动作做了降重安排，目的是先把代偿压下来。");
  }

  if (!pieces.length) {
    pieces.push("今天的计划主要根据你的目标部位、可用时间和最近训练完成情况生成。");
  }

  return pieces.join("");
}

function buildReminderMessage(plan) {
  return `30 分钟后开始${plan.target_area}训练，今日重点是${plan.focus_summary}。`;
}

function buildPlan(request, seeds) {
  const { profile, exercises, logs } = seeds;
  const durationMinutes = Number(request.duration_minutes);
  const targetArea = request.target_area;

  if (!targetArea || !TARGET_ALIASES[targetArea]) {
    return {
      error_code: "INVALID_TARGET_AREA",
      message: "当前仅支持臀腿、背薄、肩颈、核心、体态改善。"
    };
  }

  if (!durationMinutes || durationMinutes < 10) {
    return {
      error_code: "DURATION_TOO_SHORT",
      message: "当前 Demo 最少支持 10 分钟训练时长。"
    };
  }

  const recentSessions = listRecentSessions(logs, targetArea).slice(0, 3);
  const recentExerciseLogs = flattenExerciseLogs(recentSessions);
  const pool = getExercisesForTarget(exercises, targetArea);
  const template = buildTemplate(durationMinutes);
  const usedIds = new Set();
  const selectedItems = [];
  let totalMinutes = 0;

  const activation = chooseActivationExercise(pool, profile, recentExerciseLogs);
  const mobility = chooseMobilityExercise(pool, profile);

  template.forEach((slotType) => {
    let exercise = null;

    if (slotType === "activation" && activation && !usedIds.has(activation.exercise_id)) {
      exercise = activation;
    } else if (slotType === "mobility" && mobility && !usedIds.has(mobility.exercise_id)) {
      exercise = mobility;
    } else {
      exercise = pool.find((item) => item.exercise_type === slotType && !usedIds.has(item.exercise_id)) || null;
    }

    if (!exercise) return;

    const replacement = shouldReplaceExercise(exercise, recentExerciseLogs);
    if (replacement.replace) {
      const alternative = pickAlternativeExercise(exercises, exercise, pool, usedIds);
      if (alternative) exercise = alternative;
    }

    const latestLog = getLatestExerciseLog(recentExerciseLogs, exercise.exercise_id);
    const feedbackInterpretation = interpretFeedback(latestLog?.feedback || "");
    const adjustment = applyWeightAdjustment(latestLog, feedbackInterpretation);

    const item = {
      order: selectedItems.length + 1,
      exercise_id: exercise.exercise_id,
      name: exercise.name,
      type: exercise.exercise_type,
      sets: latestLog?.actual_sets || exercise.default_sets,
      reps: latestLog?.actual_reps || exercise.default_reps,
      weight: adjustment.suggested_weight || exercise.default_weight,
      rest_seconds: exercise.default_rest_seconds,
      estimated_minutes: exercise.estimated_minutes,
      reason: buildExerciseReason(exercise, latestLog, adjustment, profile),
      adjustment_type: adjustment.adjustment_type,
      based_on_last_log: latestLog
        ? {
            date: latestLog.date,
            weight: latestLog.actual_weight,
            feedback: latestLog.feedback
          }
        : null
    };

    if (totalMinutes + item.estimated_minutes > durationMinutes + 2) return;

    selectedItems.push(item);
    usedIds.add(exercise.exercise_id);
    totalMinutes += item.estimated_minutes;

    if (feedbackInterpretation.left_weak || feedbackInterpretation.right_weak) {
      const supportExercise = (exercise.support_exercises || [])
        .map((name) => findExerciseByName(exercises, name))
        .find((candidate) => candidate && candidate.target_area === targetArea && !usedIds.has(candidate.exercise_id));

      if (supportExercise && totalMinutes + supportExercise.estimated_minutes <= durationMinutes + 2) {
        selectedItems.push({
          order: selectedItems.length + 1,
          exercise_id: supportExercise.exercise_id,
          name: supportExercise.name,
          type: supportExercise.exercise_type,
          sets: supportExercise.default_sets,
          reps: supportExercise.default_reps,
          weight: supportExercise.default_weight,
          rest_seconds: supportExercise.default_rest_seconds,
          estimated_minutes: supportExercise.estimated_minutes,
          reason: "上次有左右发力不均，这次补一个支持动作来强化弱侧控制。",
          adjustment_type: "support"
        });
        usedIds.add(supportExercise.exercise_id);
        totalMinutes += supportExercise.estimated_minutes;
      }
    }
  });

  const focusSummary = deriveFocusFromItems(selectedItems);
  const startTime = request.start_time || null;
  const reminderTime = computeReminderTime(startTime);

  return {
    plan_id: `plan_${crypto.randomUUID()}`,
    plan_title: `今日${targetArea}训练计划`,
    target_area: targetArea,
    duration_minutes: durationMinutes,
    estimated_duration_minutes: totalMinutes,
    start_time: startTime,
    reminder_time: reminderTime,
    reminder_message: reminderTime ? buildReminderMessage({ target_area: targetArea, focus_summary: focusSummary }) : null,
    focus_summary: focusSummary,
    plan_reason: buildPlanReason(profile, targetArea, recentSessions, selectedItems),
    safety_note: "如果训练中出现刺痛、麻、放射痛或不适加重，请停止对应动作。本工具不能判断医学问题，如不适持续，请咨询专业人士。",
    profile_snapshot: {
      training_level: profile.training_level,
      goals: profile.goals,
      body_limits: profile.body_limits
    },
    recent_reference: recentSessions.map((session) => ({
      date: session.date,
      target_area: session.target_area,
      session_feedback: session.session_feedback
    })),
    exercises: selectedItems
  };
}

function createReminder(payload) {
  const reminder = {
    reminder_id: `rem_${crypto.randomUUID()}`,
    channel: payload.channel,
    destination: payload.destination,
    plan_id: payload.plan_id,
    reminder_time: payload.reminder_time,
    start_time: payload.start_time,
    message: payload.message,
    status: "pending",
    created_at: new Date().toISOString()
  };
  reminders.push(reminder);
  return reminder;
}

function publicBarkConfig(barkConfig) {
  return {
    base_url: barkConfig.base_url || ""
  };
}

function validateBarkConfig(barkConfig) {
  if (!barkConfig.base_url) {
    return "Bark 配置不完整，请检查 base_url。";
  }
  if (!/^https:\/\/api\.day\.app\//.test(barkConfig.base_url)) {
    return "Bark base_url 格式不正确，应类似 https://api.day.app/你的key/ 。";
  }
  return null;
}

async function sendBarkReminder(reminder, barkConfig) {
  const response = await requestJson(barkConfig.base_url, {
    title: "GymPlan Espresso 提醒",
    body: reminder.message,
    group: "GymPlan Espresso",
    icon: "https://openai.com/favicon.ico"
  });

  reminder.status = "sent";
  reminder.sent_at = new Date().toISOString();
  reminder.provider_response = response;
  return reminder;
}

function scheduleReminder(reminder, barkConfig) {
  if (reminder.channel !== "bark") return reminder;

  if (IS_VERCEL) {
    reminder.status = "simulated";
    reminder.delivery_mode = "vercel_demo";
    reminder.note = "Vercel Serverless 不能保持长期定时器，线上演示模式仅记录提醒。";
    return reminder;
  }

  const delayMs = computeDelayUntil(reminder.reminder_time);
  reminder.scheduled_for = reminder.reminder_time;
  reminder.delivery_mode = delayMs <= 5000 ? "send_soon" : "scheduled";

  const timer = setTimeout(async () => {
    try {
      await sendBarkReminder(reminder, barkConfig);
    } catch (error) {
      reminder.status = "failed";
      reminder.error = error.message;
    } finally {
      reminderTimers.delete(reminder.reminder_id);
    }
  }, delayMs);

  reminderTimers.set(reminder.reminder_id, timer);
  return reminder;
}

function parseExerciseFeedbackEntry(entry) {
  const feedback = String(entry.feedback || "");
  const interpretation = interpretFeedback(feedback);
  let nextAdjustment = "下次先维持当前安排。";

  if (interpretation.red_flag) {
    nextAdjustment = "下次建议停用或替换该动作，并尽快确认不适来源。";
  } else if (interpretation.too_heavy) {
    nextAdjustment = "下次降低 10%-15% 重量，必要时减少 1 组。";
  } else if (interpretation.minor_compensation || interpretation.left_weak || interpretation.right_weak) {
    nextAdjustment = "下次暂不加重，保留激活或支持动作，优先修正代偿。";
  } else if (interpretation.stable) {
    nextAdjustment = "下次可维持或小幅加重 2.5-5kg。";
  }

  return {
    side_imbalance: interpretation.left_weak ? "左侧发力弱" : interpretation.right_weak ? "右侧发力弱" : null,
    compensation: interpretation.compensation_area,
    pain_or_discomfort: interpretation.red_flag ? "明显不适" : interpretation.minor_compensation ? "轻微不适" : null,
    intensity_feedback: interpretation.too_heavy ? "强度偏高" : interpretation.stable ? "可接受" : "待观察",
    next_adjustment: nextAdjustment,
    system_interpretation: interpretation.red_flag
      ? "出现高风险反馈，建议停止或替换动作。"
      : interpretation.too_heavy
      ? "动作完成度或强度偏高，需要降重。"
      : interpretation.minor_compensation || interpretation.left_weak || interpretation.right_weak
      ? "存在代偿或发力不均，先稳住强度并加入支持动作。"
      : "当前动作表现基本稳定。"
  };
}

function saveWorkoutFeedback(body, seeds) {
  const logs = seeds.logs;
  const profile = seeds.profile;
  const sessionId = `session_${crypto.randomUUID()}`;

  const parsedEntries = (body.exercise_feedback || []).map((entry) => {
    const parsed = parseExerciseFeedbackEntry(entry);
    return {
      exercise_id: entry.exercise_id,
      exercise_name: entry.exercise_name,
      planned_sets: entry.planned_sets,
      actual_sets: entry.actual_sets,
      planned_reps: entry.planned_reps,
      actual_reps: entry.actual_reps,
      planned_weight: entry.planned_weight,
      actual_weight: entry.actual_weight,
      completed: entry.completed,
      feedback: entry.feedback,
      system_interpretation: parsed.system_interpretation,
      next_adjustment: parsed.next_adjustment,
      parsed_feedback: parsed
    };
  });

  const session = {
    session_id: sessionId,
    user_id: profile.user_id,
    date: body.date || new Date().toISOString().slice(0, 10),
    target_area: body.target_area,
    planned_duration_minutes: body.planned_duration_minutes,
    actual_duration_minutes: body.actual_duration_minutes,
    start_time: body.start_time || null,
    session_feedback: body.overall_feedback || "",
    exercise_logs: parsedEntries
  };

  logs.push(session);
  writeJson(FILES.logs, logs);
  return session;
}

function summarizeHistory(logs) {
  return logs
    .slice()
    .sort((a, b) => new Date(b.date) - new Date(a.date))
    .map((session) => ({
      session_id: session.session_id,
      date: session.date,
      target_area: session.target_area,
      planned_duration_minutes: session.planned_duration_minutes,
      actual_duration_minutes: session.actual_duration_minutes,
      session_feedback: session.session_feedback,
      exercises: (session.exercise_logs || []).map((item) => ({
        exercise_name: item.exercise_name,
        actual_weight: item.actual_weight,
        actual_sets: item.actual_sets,
        actual_reps: item.actual_reps,
        feedback: item.feedback,
        next_adjustment: item.next_adjustment
      }))
    }));
}

async function handleRequest(req, res) {
  const requestUrl = new URL(req.url, `http://${req.headers.host}`);
  const { pathname } = requestUrl;

  try {
    const seeds = loadSeeds();

    if (req.method === "GET" && pathname === "/api/health") {
      return sendJson(res, 200, {
        ok: true,
        app: "GymPlan Espresso Personalized MVP",
        now: new Date().toISOString()
      });
    }

    if (req.method === "GET" && pathname === "/api/profile") {
      return sendJson(res, 200, seeds.profile);
    }

    if (req.method === "POST" && pathname === "/api/profile") {
      const body = await readBody(req);
      const nextProfile = deepNormalize({ ...seeds.profile, ...body });
      writeJson(FILES.profile, nextProfile);
      return sendJson(res, 200, nextProfile);
    }

    if (req.method === "GET" && pathname === "/api/history") {
      const targetArea = requestUrl.searchParams.get("target_area");
      const logs = targetArea ? seeds.logs.filter((item) => item.target_area === targetArea) : seeds.logs;
      return sendJson(res, 200, summarizeHistory(logs));
    }

    if (req.method === "GET" && pathname === "/api/reminders") {
      return sendJson(res, 200, reminders);
    }

    if (req.method === "GET" && pathname === "/api/bark-config") {
      return sendJson(res, 200, publicBarkConfig(seeds.barkConfig));
    }

    if (req.method === "POST" && pathname === "/api/bark-config") {
      const body = await readBody(req);
      const nextConfig = {
        ...seeds.barkConfig,
        base_url: String(body.base_url || "").trim()
      };
      writeJson(FILES.barkConfig, nextConfig);
      return sendJson(res, 200, publicBarkConfig(nextConfig));
    }

    if (req.method === "GET" && pathname === "/api/exercises") {
      const targetArea = requestUrl.searchParams.get("target_area");
      const exercises = targetArea ? seeds.exercises.filter((item) => item.target_area === targetArea) : seeds.exercises;
      return sendJson(res, 200, exercises);
    }

    if (req.method === "GET" && pathname === "/api/rules") {
      return sendJson(res, 200, seeds.rules);
    }

    if (req.method === "POST" && pathname === "/api/parse-query") {
      const body = await readBody(req);
      const query = String(body.query || "").trim();
      if (!query) {
        return sendJson(res, 400, { message: "请输入今天想练多久、练哪里、几点开始。" });
      }
      return sendJson(res, 200, parseTrainingQuery(query));
    }

    if (req.method === "POST" && pathname === "/api/training-plans") {
      const body = await readBody(req);
      const payload = body.query
        ? parseTrainingQuery(String(body.query))
        : {
            duration_minutes: body.duration_minutes,
            target_area: body.target_area,
            start_time: body.start_time || null
          };

      if (!payload.duration_minutes || !payload.target_area) {
        return sendJson(res, 400, {
          message: "请至少提供训练时长和目标部位。",
          parsed: payload
        });
      }

      const plan = buildPlan(payload, seeds);
      if (plan.error_code) return sendJson(res, 400, plan);
      return sendJson(res, 200, plan);
    }

    if (req.method === "POST" && pathname === "/api/parse-feedback") {
      const body = await readBody(req);
      const feedback = String(body.feedback || "");
      if (!feedback) {
        return sendJson(res, 400, { message: "请提供动作反馈内容。" });
      }
      return sendJson(res, 200, parseExerciseFeedbackEntry({ feedback }));
    }

    if (req.method === "POST" && pathname === "/api/workout-feedback") {
      const body = await readBody(req);
      if (!body.target_area || !Array.isArray(body.exercise_feedback) || body.exercise_feedback.length === 0) {
        return sendJson(res, 400, { message: "请提交训练部位和至少一条动作反馈。" });
      }
      const session = saveWorkoutFeedback(body, seeds);
      return sendJson(res, 200, session);
    }

    if (req.method === "POST" && pathname === "/api/reminders") {
      const body = await readBody(req);
      const { plan_id, start_time, reminder_time, channel, message } = body;
      if (!plan_id || !start_time || !reminder_time || !channel) {
        return sendJson(res, 400, { message: "提醒信息不完整，请补充开始时间和提醒方式。" });
      }
      if (channel !== "bark") {
        return sendJson(res, 400, { message: "当前版本仅支持 Bark 推送。" });
      }

      const overrideConfig = body.destination ? { ...seeds.barkConfig, base_url: String(body.destination).trim() } : seeds.barkConfig;
      const barkConfigError = validateBarkConfig(overrideConfig);

      const reminder = createReminder({
        plan_id,
        start_time,
        reminder_time,
        channel,
        destination: overrideConfig.base_url || "demo",
        message: message || "GymPlan Espresso 训练提醒"
      });

      if (barkConfigError) {
        reminder.status = "simulated";
        reminder.delivery_mode = "simulated";
        reminder.error = barkConfigError;
      } else {
        scheduleReminder(reminder, overrideConfig);
      }

      return sendJson(res, 200, reminder);
    }

    const filePath = pathname === "/" ? path.join(PUBLIC_DIR, "index.html") : path.join(PUBLIC_DIR, pathname);
    if (filePath.startsWith(PUBLIC_DIR)) {
      return serveStaticFile(res, filePath);
    }

    res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
    res.end("Not found");
  } catch (error) {
    sendJson(res, 500, {
      message: "服务端处理失败",
      detail: error.message
    });
  }
}

if (require.main === module) {
  const server = http.createServer(handleRequest);
  server.listen(PORT, () => {
    console.log(`GymPlan Espresso Personalized MVP running at http://localhost:${PORT}`);
  });
}

module.exports = handleRequest;
