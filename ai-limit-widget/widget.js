// AI 주간 한도: Claude·Codex의 남은 한도를 직접 기록하고, 속도로 소진을 예측한다. 데이터는 이 iPhone 안에만 있다.
const AIS = [{ id: "claude", name: "Claude" }, { id: "codex", name: "Codex" }];
const HOUR = 3600000, WEEK = 7 * 24 * HOUR, LOW = 15, STEP = 5;
const GROUND = "#15181D", INK = "#E8EAED", GRAY = "#E8EAEDB3", BLUE = "#5B93FF", RED = "#FF5A4F";
const FULL = { maxWidth: "infinity", maxHeight: "infinity" };
const LEFT = { maxWidth: "infinity", frameAlign: "leading" };
const t = (s, font, weight, o = {}) => Text(String(s), { font, weight, color: INK, lineLimit: 1, ...o });
const second = (s, font = 13, o = {}) => t(s, font, "regular", { color: GRAY, ...o });
const FORMATS = new Map(), formatOf = (locale, options) => { const key = locale + JSON.stringify(options); if (!FORMATS.has(key)) FORMATS.set(key, new Intl.DateTimeFormat(locale, options)); return FORMATS.get(key); };

const st = (ctx, id) => ctx.state[id] ?? { pct: null, resetAt: null, weeks: [] };
const low = p => p !== null && p <= LOW;
const colorOf = p => (low(p) ? RED : BLUE);
const when = (ctx, ms) => formatOf(ctx.locale, { weekday: "short", hour: "numeric", timeZone: ctx.timeZone }).format(new Date(ms));
const live = (ctx, a) => a.resetAt && a.resetAt > ctx.now;
const span = ms => { const h = Math.max(0, Math.floor(ms / HOUR)); return h >= 48 ? Math.floor(h / 24) + "일" : h + "시간"; };   // 2일 넘으면 일, 아니면 시간

// 리셋 이후 실제 기록한 잔량으로 사용 속도를 구한다. 6시간이 안 지났으면 예측하지 않는다.
function endOf(ctx, a) {
  if (a.pct === null || !live(ctx, a)) return null;
  const el = ctx.now - (a.resetAt - WEEK);
  if (el < 6 * HOUR) return null;
  return a.pct - ((100 - a.pct) / el) * (a.resetAt - ctx.now);
}
function forecast(ctx, a) {
  if (a.pct === null) return "잔량을 기록하면 예측 시작";
  if (!a.resetAt) return "리셋될 때 ↺를 누르면 예측";
  if (!live(ctx, a)) return "리셋 시각 지남 · ↺로 새 주 시작";
  const end = endOf(ctx, a);
  if (end === null) return "리셋 후 6시간부터 예측";
  if (end < 0) { const rate = (100 - a.pct) / (ctx.now - (a.resetAt - WEEK)); return "소진 예상 " + when(ctx, ctx.now + a.pct / rate); }
  return "리셋 때 약 " + Math.round(end) + "% 남을 듯";
}
function verdict(a) {
  const w = a.weeks;
  if (w.length < 2) return "구독 판단: 주간 기록 " + w.length + "/2";
  const avg = Math.round(w.reduce((s, x) => s + x.left, 0) / w.length), lows = w.filter(x => x.left <= LOW).length;
  if (lows * 2 >= w.length) return "구독 유지 · 자주 바닥남";
  if (avg >= 70) return "해지 검토 · 평균 " + avg + "% 남김";
  if (avg >= 40) return "다운그레이드 검토 · 평균 " + avg + "% 남김";
  return "구독 유지 · 평균 " + avg + "% 남김";
}
function advice(ctx, short) {
  const [c, x] = AIS.map(ai => endOf(ctx, st(ctx, ai.id)));
  if (c === null || x === null) return short ? "두 AI 리셋 기록 후 배분 추천" : "배분 추천: 두 AI 모두 리셋을 기록하면 시작";
  if (c < 0 && x < 0) return short ? "둘 다 부족: 급한 일만" : "배분 추천: 둘 다 부족 예상, 급한 일만 하고 나머지는 리셋 뒤로";
  if (c < 0) return short ? "Claude 부족: 코딩은 Codex로" : "배분 추천: Claude 부족 예상, 코딩·반복 작업은 Codex로";
  if (x < 0) return short ? "Codex 부족: 코딩도 Claude로" : "배분 추천: Codex 부족 예상, 코딩도 Claude Code로";
  if (c >= 40 && x >= 40) return short ? "둘 다 여유: 큰 작업 진행" : "배분 추천: 둘 다 여유, 미뤄둔 자동화·큰 작업 진행";
  if (c >= 40) return short ? "Claude 여유: 보고서·분석 몰기" : "배분 추천: Claude 여유, 보고서·분석을 Claude에 몰기";
  if (x >= 40) return short ? "Codex 여유: 코딩·검토 몰기" : "배분 추천: Codex 여유, 코딩·검토를 Codex에 몰기";
  return short ? "속도 적정: 지금 배분 유지" : "배분 추천: 속도 적정, 지금 배분 유지";
}

const ring = (p, d, lw, font) => ZStack({ width: d, height: d },
  Circle({ stroke: { color: INK, opacity: 0.18 }, lineWidth: lw }),
  Circle({ stroke: colorOf(p), lineWidth: lw, lineCap: "round", trim: [0, p ? p / 100 : 0.001], rotation: -90, hidden: !p, accentable: true }),
  t(p === null ? "—" : p + "%", font, "bold", { color: low(p) ? RED : INK, contentTransition: "numericText", label: p === null ? "잔량 미기록" : "잔량 " + p + "%" }));
const until = (ctx, a) => live(ctx, a)
  ? HStack({ spacing: 4, ...LEFT }, second("리셋까지", 13, { fixedSize: true }), Text({ date: a.resetAt, style: "relative", font: 13, color: GRAY, lineLimit: 1 }))
  : second(a.resetAt ? "리셋 시각 지남" : "리셋 시각 미기록", 13, LEFT);
const edge = { color: { color: INK, opacity: 0.25 }, width: 1 };
const btn = (label, voice, action, id, hidden) => Button({ action, args: { id }, hidden }, t(label, 15, "semibold", { label: voice, height: 32, maxWidth: "infinity", border: edge, cornerRadius: 10 }));
const controls = (ai, a) => HStack({ spacing: 8 },
  btn("−5%", ai.name + " 5% 사용", "down", ai.id, a.pct === 0),
  btn("+5%", ai.name + " 5% 되돌리기", "up", ai.id, a.pct === 100),
  Button({ action: "reset", args: { id: ai.id } }, Icon("arrow-counter-clockwise", { label: ai.name + " 리셋됨", font: 17, weight: "semibold", color: INK, height: 32, maxWidth: "infinity", border: edge, cornerRadius: 10 })));

// 남은 시간은 시간 단위로 적고, 2시간마다 새 그림으로 바뀐다.
const short = (ctx, a, tiny) => second(live(ctx, a) ? span(a.resetAt - ctx.now) : a.resetAt ? (tiny ? "지남" : "리셋 지남") : (tiny ? "미기록" : "리셋 미기록"), 13, LEFT);
// small: 잔량이 더 적은 AI 하나를 크게, 다른 AI는 한 줄로.
const focus = ctx => { const known = AIS.filter(ai => st(ctx, ai.id).pct !== null); return known.length ? known.reduce((m, ai) => (st(ctx, ai.id).pct < st(ctx, m.id).pct ? ai : m)) : AIS[0]; };
function small(ctx) {
  const ai = focus(ctx), a = st(ctx, ai.id);
  return VStack({ align: "leading", spacing: 0, ...FULL },
    HStack({ spacing: 8, align: "top" }, ring(a.pct, 58, 6, 15), VStack({ align: "leading", spacing: 8, ...LEFT }, t(ai.name, 15, "semibold"), short(ctx, a, true))),
    Spacer({ minLength: 8 }),
    HStack({ spacing: 8, margin: { horizontal: -4, bottom: -4 } }, btn("−5%", ai.name + " 5% 사용", "down", ai.id, a.pct === 0),
      Button({ action: "reset", args: { id: ai.id } }, Icon("arrow-counter-clockwise", { label: ai.name + " 리셋됨", font: 17, weight: "semibold", color: INK, height: 32, maxWidth: "infinity", border: edge, cornerRadius: 10 }))));
}
const mediumCol = (ctx, ai) => { const a = st(ctx, ai.id); return VStack({ align: "leading", spacing: 8, maxWidth: "infinity" },
  HStack({ spacing: 10 }, ring(a.pct, 76, 8, 20), VStack({ align: "leading", spacing: 8, ...LEFT }, t(ai.name, 15, "semibold"), short(ctx, a, true))),
  controls(ai, a)); };
const block = (ctx, ai) => { const a = st(ctx, ai.id); return VStack({ align: "leading", spacing: 8 },
  HStack({ spacing: 14 }, ring(a.pct, 76, 8, 20), VStack({ align: "leading", spacing: 6, ...LEFT },
    t(ai.name + (low(a.pct) ? " · 한도 부족" : ""), 15, "semibold", { color: low(a.pct) ? RED : INK }), until(ctx, a), second(forecast(ctx, a), 13, LEFT), second(verdict(a), 13, LEFT))),
  controls(ai, a)); };
const rules = () => VStack({ align: "leading", spacing: 4, ...LEFT },
  second("↺를 누를 때마다 그 주의 마감 잔량이 1주 기록돼요.", 13, { lineLimit: 2 }),
  second("2주 이상 쌓이면 AI별로 판단해요.", 13),
  t("평균 70% 이상 남김 → 해지 검토", 13, "semibold"),
  t("평균 40% 이상 남김 → 다운그레이드 검토", 13, "semibold"),
  t("절반 이상 주에 15% 이하 → 유지", 13, "semibold"));
function history(ctx, h) {
  const data = AIS.flatMap(ai => st(ctx, ai.id).weeks.map(w => ({ x: formatOf(ctx.locale, { month: "numeric", day: "numeric", timeZone: ctx.timeZone }).format(new Date(w.d)), y: w.left, series: ai.name })));
  return VStack({ align: "leading", spacing: 8, height: h, ...LEFT }, t("주간 마감 잔량", 15, "semibold"),
    data.length ? Chart({ type: "line", data, domain: [0, 100], goal: LOW, mark: { dot: 6 }, legend: true, ...FULL }) : rules(), data.length ? second(AIS.map(ai => ai.name + ": " + verdict(st(ctx, ai.id))).join("  ·  "), 13, { lineLimit: 2 }) : null);
}
const top = ctx => VStack({ align: "leading", spacing: 0, ...LEFT },
  block(ctx, AIS[0]), Spacer({ minLength: 8 }), block(ctx, AIS[1]), Spacer({ minLength: 8 }), t(advice(ctx), 15, "semibold", { lineLimit: 2, ...LEFT }));

function view(ctx) {
  const f = ctx.family;
  if (f === "small") return small(ctx);
  if (f === "medium") return HStack({ spacing: 8, align: "top", ...FULL }, mediumCol(ctx, AIS[0]), mediumCol(ctx, AIS[1]));
  if (f === "large") return top(ctx);
  if (f === "extraWide") return HStack({ spacing: 32, align: "top", ...FULL }, top(ctx), history(ctx, 318));
  return VStack({ align: "leading", spacing: 16, ...FULL }, top(ctx), history(ctx, 190));
}

widget = {
  layout: 2,
  initialState: { claude: { pct: null, resetAt: null, weeks: [] }, codex: { pct: null, resetAt: null, weeks: [] } },
  refreshMinutes: 360,
  timeline(ctx) { return Array.from({ length: 12 }, (_, i) => ({ at: ctx.now + (i + 1) * 2 * HOUR, state: {} })); },
  actions: {
    down(ctx, args) { const a = st(ctx, args.id); a.pct = Math.max(0, (a.pct ?? 100) - STEP); ctx.state[args.id] = a; },
    up(ctx, args) { const a = st(ctx, args.id); a.pct = Math.min(100, (a.pct ?? 100) + STEP); ctx.state[args.id] = a; },
    // 리셋된 순간에 누른다: 지난 주 마감 잔량을 남기고, 다음 리셋을 7일 뒤로 잡는다.
    reset(ctx, args) { const a = st(ctx, args.id); if (a.pct !== null && a.resetAt) a.weeks = [...a.weeks, { d: ctx.now, left: a.pct }].slice(-8); a.pct = 100; a.resetAt = ctx.now + WEEK; ctx.state[args.id] = a; },
  },
  leftOut: { small: ["up"] },
  render(ctx) { return ZStack({ containerBackground: { linear: [GROUND, GROUND] }, tint: BLUE, color: INK, design: "rounded", lineGap: 3, padding: 4, ...FULL }, view(ctx)); },
  extraWide: ctx => widget.render(ctx),
  lockScreen: {
    circular: ctx => { const a = st(ctx, "claude"); return Gauge({ value: a.pct ?? 0, min: 0, max: 100, valueLabel: a.pct === null ? "—" : String(a.pct), label: "Claude", style: "circularCapacity" }); },
    rectangular: ctx => VStack({ align: "leading", spacing: 0, maxWidth: "infinity", frameAlign: "leading" },
      Text("AI 주간 한도", { font: 15, weight: "semibold", lineLimit: 1 }),
      AIS.map(ai => { const a = st(ctx, ai.id); return Text(ai.name + " " + (a.pct === null ? "—" : a.pct + "%") + (live(ctx, a) ? " · " + span(a.resetAt - ctx.now) : ""), { font: 15, lineLimit: 1, minScale: 0.6 }); })),
    inline: ctx => Text(AIS.map(ai => { const p = st(ctx, ai.id).pct; return ai.name + " " + (p === null ? "—" : p + "%"); }).join(" · "), { lineLimit: 1, minScale: 0.6 }),
  },
};
