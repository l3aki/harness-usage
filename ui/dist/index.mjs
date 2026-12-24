import { useAppApi, useNavigate } from "@kirocrew/app-sdk";
import { Btn, Card, EmptyState, ErrorNotice, PageHeader, SegmentedControl, Skeleton, StatCard } from "@kirocrew/app-sdk/ui";
import { Boxes, ChevronRight, Inbox } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Fragment, jsx, jsxs } from "react/jsx-runtime";
// src/api.ts
var BASE = "/api/apps/harness-usage";
function windowLabel(minutes, fallback) {
	if (!minutes) return fallback;
	if (minutes % 1440 === 0) return `${minutes / 1440}-day window`;
	if (minutes % 60 === 0) return `${minutes / 60}-hour window`;
	return `${minutes}-minute window`;
}
function codexWindows(codex) {
	if (!codex) return null;
	const out = [];
	for (const [w, fallback] of [[codex.five_hour, "5-hour window"], [codex.weekly, "7-day window"]]) if (w) out.push({
		label: windowLabel(w.window_minutes, fallback),
		usedPercent: w.used_percent,
		resetsAt: w.resets_at,
		stale: w.stale
	});
	return out;
}
function kiroWindows(billing) {
	if (!billing || billing.percentage == null) return null;
	return [{
		label: "Credits",
		usedPercent: billing.percentage,
		resetsAt: null,
		resetsText: billing.resets ?? null
	}];
}
var compact = new Intl.NumberFormat("en-US", {
	notation: "compact",
	maximumFractionDigits: 1
});
var whole = new Intl.NumberFormat("en-US");
var usd = new Intl.NumberFormat("en-US", {
	style: "currency",
	currency: "USD",
	minimumFractionDigits: 2,
	maximumFractionDigits: 2
});
var oneDecimal = new Intl.NumberFormat("en-US", { maximumFractionDigits: 1 });
var dateTime = new Intl.DateTimeFormat("en-US", {
	month: "short",
	day: "numeric",
	hour: "2-digit",
	minute: "2-digit",
	hour12: false
});
var dayLabel = new Intl.DateTimeFormat("en-US", {
	month: "short",
	day: "numeric"
});
var fmtCompact = (n) => compact.format(n);
var fmtNumber = (n) => whole.format(n);
var fmtUsd = (n) => usd.format(n);
var fmtCredits = (n) => oneDecimal.format(n);
var fmtShare = (p) => `${Math.round(p)}%`;
var fmtDateTime = (epochSeconds) => dateTime.format(/* @__PURE__ */ new Date(epochSeconds * 1e3));
var fmtDay = (iso) => dayLabel.format(/* @__PURE__ */ new Date(`${iso}T12:00:00`));
/** Same thresholds as the host's utils/metricColor.ts, on the used share. */
function usedTone(usedPercent) {
	return usedPercent > 90 ? "danger" : usedPercent > 70 ? "warn" : "muted";
}
// src/logos/claude.svg
var claude_default = "data:image/svg+xml,%3csvg%20role='img'%20viewBox='0%200%2024%2024'%20xmlns='http://www.w3.org/2000/svg'%3e%3ctitle%3eClaude%3c/title%3e%3cpath%20d='m4.7144%2015.9555%204.7174-2.6471.079-.2307-.079-.1275h-.2307l-.7893-.0486-2.6956-.0729-2.3375-.0971-2.2646-.1214-.5707-.1215-.5343-.7042.0546-.3522.4797-.3218.686.0608%201.5179.1032%202.2767.1578%201.6514.0972%202.4468.255h.3886l.0546-.1579-.1336-.0971-.1032-.0972L6.973%209.8356l-2.55-1.6879-1.3356-.9714-.7225-.4918-.3643-.4614-.1578-1.0078.6557-.7225.8803.0607.2246.0607.8925.686%201.9064%201.4754%202.4893%201.8336.3643.3035.1457-.1032.0182-.0728-.164-.2733-1.3539-2.4467-1.445-2.4893-.6435-1.032-.17-.6194c-.0607-.255-.1032-.4674-.1032-.7285L6.287.1335%206.6997%200l.9957.1336.419.3642.6192%201.4147%201.0018%202.2282%201.5543%203.0296.4553.8985.2429.8318.091.255h.1579v-.1457l.1275-1.706.2368-2.0947.2307-2.6957.0789-.7589.3764-.9107.7468-.4918.5828.2793.4797.686-.0668.4433-.2853%201.8517-.5586%202.9021-.3643%201.9429h.2125l.2429-.2429.9835-1.3053%201.6514-2.0643.7286-.8196.85-.9046.5464-.4311h1.0321l.759%201.1293-.34%201.1657-1.0625%201.3478-.8804%201.1414-1.2628%201.7-.7893%201.36.0729.1093.1882-.0183%202.8535-.607%201.5421-.2794%201.8396-.3157.8318.3886.091.3946-.3278.8075-1.967.4857-2.3072.4614-3.4364.8136-.0425.0304.0486.0607%201.5482.1457.6618.0364h1.621l3.0175.2247.7892.522.4736.6376-.079.4857-1.2142.6193-1.6393-.3886-3.825-.9107-1.3113-.3279h-.1822v.1093l1.0929%201.0686%202.0035%201.8092%202.5075%202.3314.1275.5768-.3218.4554-.34-.0486-2.2039-1.6575-.85-.7468-1.9246-1.621h-.1275v.17l.4432.6496%202.3436%203.5214.1214%201.0807-.17.3521-.6071.2125-.6679-.1214-1.3721-1.9246L14.38%2017.959l-1.1414-1.9428-.1397.079-.674%207.2552-.3156.3703-.7286.2793-.6071-.4614-.3218-.7468.3218-1.4753.3886-1.9246.3157-1.53.2853-1.9004.17-.6314-.0121-.0425-.1397.0182-1.4328%201.9672-2.1796%202.9446-1.7243%201.8456-.4128.164-.7164-.3704.0667-.6618.4008-.5889%202.386-3.0357%201.4389-1.882.929-1.0868-.0062-.1579h-.0546l-6.3385%204.1164-1.1293.1457-.4857-.4554.0608-.7467.2307-.2429%201.9064-1.3114Z'/%3e%3c/svg%3e";
// src/logos/copilot.svg
var copilot_default = "data:image/svg+xml,%3csvg%20role='img'%20viewBox='0%200%2024%2024'%20xmlns='http://www.w3.org/2000/svg'%3e%3ctitle%3eGitHub%20Copilot%3c/title%3e%3cpath%20d='M23.922%2016.997C23.061%2018.492%2018.063%2022.02%2012%2022.02%205.937%2022.02.939%2018.492.078%2016.997A.641.641%200%200%201%200%2016.741v-2.869a.883.883%200%200%201%20.053-.22c.372-.935%201.347-2.292%202.605-2.656.167-.429.414-1.055.644-1.517a10.098%2010.098%200%200%201-.052-1.086c0-1.331.282-2.499%201.132-3.368.397-.406.89-.717%201.474-.952C7.255%202.937%209.248%201.98%2011.978%201.98c2.731%200%204.767.957%206.166%202.093.584.235%201.077.546%201.474.952.85.869%201.132%202.037%201.132%203.368%200%20.368-.014.733-.052%201.086.23.462.477%201.088.644%201.517%201.258.364%202.233%201.721%202.605%202.656a.841.841%200%200%201%20.053.22v2.869a.641.641%200%200%201-.078.256Zm-11.75-5.992h-.344a4.359%204.359%200%200%201-.355.508c-.77.947-1.918%201.492-3.508%201.492-1.725%200-2.989-.359-3.782-1.259a2.137%202.137%200%200%201-.085-.104L4%2011.746v6.585c1.435.779%204.514%202.179%208%202.179%203.486%200%206.565-1.4%208-2.179v-6.585l-.098-.104s-.033.045-.085.104c-.793.9-2.057%201.259-3.782%201.259-1.59%200-2.738-.545-3.508-1.492a4.359%204.359%200%200%201-.355-.508Zm2.328%203.25c.549%200%201%20.451%201%201v2c0%20.549-.451%201-1%201-.549%200-1-.451-1-1v-2c0-.549.451-1%201-1Zm-5%200c.549%200%201%20.451%201%201v2c0%20.549-.451%201-1%201-.549%200-1-.451-1-1v-2c0-.549.451-1%201-1Zm3.313-6.185c.136%201.057.403%201.913.878%202.497.442.544%201.134.938%202.344.938%201.573%200%202.292-.337%202.657-.751.384-.435.558-1.15.558-2.361%200-1.14-.243-1.847-.705-2.319-.477-.488-1.319-.862-2.824-1.025-1.487-.161-2.192.138-2.533.529-.269.307-.437.808-.438%201.578v.021c0%20.265.021.562.063.893Zm-1.626%200c.042-.331.063-.628.063-.894v-.02c-.001-.77-.169-1.271-.438-1.578-.341-.391-1.046-.69-2.533-.529-1.505.163-2.347.537-2.824%201.025-.462.472-.705%201.179-.705%202.319%200%201.211.175%201.926.558%202.361.365.414%201.084.751%202.657.751%201.21%200%201.902-.394%202.344-.938.475-.584.742-1.44.878-2.497Z'/%3e%3c/svg%3e";
// src/logos/deepseek.svg
var deepseek_default = "data:image/svg+xml,%3csvg%20role='img'%20viewBox='0%200%2024%2024'%20xmlns='http://www.w3.org/2000/svg'%3e%3ctitle%3eDeepSeek%3c/title%3e%3cpath%20d='M23.748%204.651c-.254-.124-.364.113-.512.233-.051.04-.094.09-.137.137-.372.397-.806.657-1.373.626-.829-.046-1.537.214-2.163.848-.133-.782-.575-1.248-1.247-1.548-.352-.155-.708-.311-.955-.65-.172-.24-.219-.509-.305-.774-.055-.16-.11-.323-.293-.35-.2-.031-.278.136-.356.276-.313.572-.434%201.202-.422%201.84.027%201.436.633%202.58%201.838%203.393.137.094.172.187.129.323-.082.28-.18.553-.266.833-.055.179-.137.218-.328.14a5.5%205.5%200%200%201-1.737-1.179c-.857-.828-1.631-1.743-2.597-2.46a12%2012%200%200%200-.689-.47c-.985-.957.13-1.743.387-1.836.27-.098.094-.433-.778-.428-.872.003-1.67.295-2.687.685a3%203%200%200%201-.465.136%209.6%209.6%200%200%200-2.883-.101c-1.885.21-3.39%201.1-4.497%202.622C.082%208.776-.231%2010.854.152%2013.02c.403%202.284%201.568%204.175%203.36%205.653%201.857%201.533%203.997%202.284%206.438%202.14%201.482-.085%203.132-.284%204.994-1.86.47.234.962.328%201.78.398.629.058%201.235-.031%201.705-.129.735-.155.684-.836.418-.961-2.155-1.004-1.682-.595-2.112-.926%201.095-1.295%202.768-3.598%203.284-6.733.05-.346.115-.834.108-1.114-.004-.171.035-.238.23-.257a4.2%204.2%200%200%200%201.545-.475c1.397-.763%201.96-2.016%202.093-3.517.02-.23-.004-.467-.247-.588M11.58%2018.168c-2.088-1.642-3.101-2.183-3.52-2.16-.39.024-.32.472-.234.763.09.288.207.487.371.74.114.167.192.416-.113.603-.673.416-1.842-.14-1.897-.168-1.361-.801-2.5-1.86-3.301-3.306-.775-1.393-1.225-2.888-1.299-4.482-.02-.385.094-.522.477-.592a4.7%204.7%200%200%201%201.53-.038c2.131.311%203.946%201.264%205.467%202.774.868.86%201.525%201.887%202.202%202.89.72%201.066%201.494%202.082%202.48%202.915.348.291.626.513.892.677-.802.09-2.14.109-3.055-.615zm1.001-6.44a.306.306%200%200%201%20.415-.287.3.3%200%200%201%20.113.074.3.3%200%200%201%20.086.214c0%20.17-.136.307-.308.307a.303.303%200%200%201-.306-.307m3.11%201.596c-.2.081-.4.151-.591.16a1.25%201.25%200%200%201-.798-.254c-.274-.23-.47-.358-.551-.758a1.7%201.7%200%200%201%20.015-.588c.07-.327-.007-.537-.238-.727-.188-.156-.426-.199-.689-.199a.6.6%200%200%201-.254-.078.253.253%200%200%201-.114-.358%201%201%200%200%201%20.192-.21c.356-.202.767-.136%201.146.016.352.144.618.408%201.001.782.392.451.462.576.685.915.176.264.336.536.446.848.066.194-.02.353-.25.45'/%3e%3c/svg%3e";
// src/logos/goose.svg
var goose_default = "data:image/svg+xml,%3csvg%20width='45'%20height='45'%20viewBox='0%200%2045%2045'%20fill='none'%20xmlns='http://www.w3.org/2000/svg'%3e%3cg%20id='logo'%20clip-path='url(%23clip0_193_5076)'%3e%3cpath%20id='Vector'%20d='M43.2098%2039.2492L39.8118%2036.4522C37.9646%2034.9318%2036.3923%2033.1051%2035.1631%2031.0529C33.4647%2028.2172%2031.1178%2025.8243%2028.3164%2024.071L26.9482%2023.2744C26.4794%2022.9485%2026.1525%2022.4405%2026.106%2021.8675C26.0762%2021.4981%2026.1647%2021.1678%2026.3712%2020.8771C27.0837%2019.873%2030.9617%2015.6995%2031.6365%2015.1411C32.5056%2014.4228%2033.4739%2013.8253%2034.3724%2013.1412C34.5001%2013.0438%2034.6283%2012.9469%2034.7545%2012.8481C34.7589%2012.8437%2034.7653%2012.8403%2034.7692%2012.8363C35.0574%2012.6088%2035.3295%2012.3671%2035.5458%2012.0803C36.5993%2010.8604%2036.5783%209.82938%2036.5783%209.82938C36.5783%209.82938%2036.5793%209.8284%2036.5798%209.82791C36.4677%209.5534%2036.0645%208.69902%2035.2449%208.29825C35.9696%208.28406%2036.7872%208.55564%2037.1582%208.91873C37.6039%208.21947%2037.8922%207.76585%2038.3404%207.00347C38.4471%206.82241%2038.5038%206.48771%2038.2998%206.30029C38.2998%206.30029%2038.2988%206.30029%2038.2978%206.30029C38.2978%206.30029%2038.2978%206.29931%2038.2978%206.29833C38.2939%206.29442%2038.289%206.29148%2038.2851%206.28757C38.2812%206.28365%2038.2787%206.27925%2038.2743%206.27485C38.2743%206.27485%2038.2734%206.27485%2038.2724%206.27485C38.2724%206.27485%2038.2724%206.27387%2038.2724%206.27289C38.2641%206.26457%2038.2548%206.25821%2038.246%206.25038C38.2406%206.245%2038.2362%206.23864%2038.2313%206.23276C38.2254%206.22787%2038.219%206.22347%2038.2137%206.21808C38.2053%206.20977%2038.2%206.19949%2038.1911%206.19166C38.1911%206.19166%2038.1897%206.19117%2038.1892%206.19166C38.1892%206.19166%2038.1892%206.19068%2038.1892%206.1897C38.1853%206.18579%2038.1804%206.18285%2038.1765%206.17894C38.1726%206.17502%2038.1696%206.17013%2038.1657%206.16621C38.1657%206.16621%2038.1642%206.16572%2038.1637%206.16621C38.1637%206.16621%2038.1637%206.16524%2038.1637%206.16426C37.9763%205.9602%2037.6416%206.01697%2037.4606%206.12364C36.4692%206.70693%2035.5047%207.33475%2034.6351%207.88525C34.6351%207.88525%2033.6046%207.86372%2032.3842%208.91775C32.097%209.13452%2031.8552%209.4066%2031.6282%209.69433C31.6238%209.69873%2031.6199%209.7046%2031.6164%209.70901C31.5171%209.83476%2031.4202%209.96297%2031.3233%2010.0912C30.6387%2010.9901%2030.0417%2011.958%2029.3234%2012.8271C28.7656%2013.5023%2024.5915%2017.3798%2023.5874%2018.0923C23.2967%2018.2988%2022.9669%2018.3879%2022.597%2018.3575C22.0245%2018.3115%2021.5161%2017.9842%2021.1902%2017.5154L20.3935%2016.1472C18.6402%2013.3448%2016.2474%2010.9989%2013.4117%209.30041C11.3594%208.0712%209.5332%206.49847%208.01234%204.65172L5.2153%201.25377C5.0773%201.08642%204.81306%201.11382%204.71422%201.30662C4.39615%201.92612%203.78888%203.23411%203.32353%204.99327C3.31227%205.03487%203.32206%205.07891%203.34946%205.11218C3.92786%205.81095%205.26717%207.35089%206.8624%208.65351C6.97348%208.74403%206.88246%208.92313%206.74447%208.88496C5.36846%208.51013%204.03062%207.90825%203.02944%207.39542C2.94772%207.35383%202.84887%207.4057%202.83713%207.49672C2.68152%208.74354%202.64139%2010.1127%202.80581%2011.5562C2.8107%2011.6032%202.84055%2011.6438%202.8841%2011.6629C4.02572%2012.1596%205.85143%2012.8804%207.76816%2013.3389C7.90713%2013.3722%207.90273%2013.5723%207.76229%2013.5992C6.26982%2013.8801%204.70688%2013.9427%203.43656%2013.9261C3.3475%2013.9251%203.28193%2014.0093%203.30591%2014.0949C3.56085%2014.9958%203.90632%2015.9118%204.3619%2016.8342C4.55029%2017.2487%204.75532%2017.6553%204.97504%2018.0532C5.01271%2018.1212%205.08562%2018.1618%205.16343%2018.1584C6.21207%2018.107%207.47946%2017.9964%208.75369%2017.7713C8.97095%2017.7331%209.08741%2018.0189%208.90391%2018.1417C8.03877%2018.7201%207.11588%2019.2183%206.25758%2019.6283C6.14259%2019.6836%206.1054%2019.8304%206.18125%2019.9327C6.69114%2020.6236%207.25191%2021.2774%207.86114%2021.8866C7.86114%2021.8866%2010.8608%2024.9763%2010.9425%2025.2185C12.6928%2023.4261%2015.5701%2021.4394%2018.7474%2019.7047C14.4921%2023.1672%2012.1198%2025.7235%2010.9258%2027.1758L10.0935%2028.3439C9.66091%2028.9507%209.2856%2029.5951%208.97193%2030.2709C7.92231%2032.5292%206.19201%2037.0966%206.19201%2037.0966C6.0594%2037.4543%206.16755%2037.8072%206.39753%2038.0371C6.40292%2038.0425%206.4083%2038.0479%206.41417%2038.0528C6.41955%2038.0582%206.42445%2038.0641%206.42983%2038.0694C6.66031%2038.2999%207.01263%2038.4076%207.37033%2038.275C7.37033%2038.275%2011.9368%2036.5447%2014.1961%2035.495C14.8719%2035.1814%2015.5168%2034.8056%2016.1231%2034.3735L17.4095%2033.457C18.0907%2032.9715%2019.0234%2033.0489%2019.615%2033.6405L22.5804%2036.6058C23.1896%2037.2151%2023.8433%2037.7758%2024.5343%2038.2857C24.637%2038.3611%2024.7833%2038.3244%2024.8386%2038.2094C25.2492%2037.3516%2025.7473%2036.4277%2026.3252%2035.5631C26.4481%2035.3796%2026.7343%2035.4965%2026.6957%2035.7133C26.4701%2036.988%2026.3605%2038.2554%2026.3086%2039.3035C26.3047%2039.3809%2026.3458%2039.4543%2026.4138%2039.4919C26.8112%2039.7121%2027.2178%2039.9172%2027.6327%2040.1051C28.5551%2040.5606%2029.4717%2040.9066%2030.3721%2041.1611C30.4577%2041.185%2030.5419%2041.1195%2030.5409%2041.0304C30.5237%2039.7596%2030.5864%2038.1967%2030.8677%2036.7047C30.8942%2036.5638%2031.0943%2036.5593%2031.1281%2036.6988C31.5861%2038.616%2032.3069%2040.4417%2032.8041%2041.5829C32.8231%2041.6264%2032.8633%2041.6558%2032.9107%2041.6612C34.3543%2041.8256%2035.7234%2041.7855%2036.9703%2041.6298C37.0618%2041.6186%2037.1136%2041.5197%2037.0715%2041.4375C36.5587%2040.4364%2035.9568%2039.0975%2035.582%2037.7225C35.5443%2037.584%2035.7229%2037.4935%2035.8135%2037.6046C37.1161%2039.1998%2038.656%2040.5391%2039.3548%2041.1175C39.3881%2041.1449%2039.4326%2041.1542%2039.4737%2041.1434C41.2333%2040.6786%2042.5413%2040.0713%2043.1604%2039.7528C43.3532%2039.6539%2043.3806%2039.3897%2043.2132%2039.2517L43.2098%2039.2492Z'%20fill='%23101010'/%3e%3c/g%3e%3cdefs%3e%3cclipPath%20id='clip0_193_5076'%3e%3crect%20width='45'%20height='45'%20fill='white'/%3e%3c/clipPath%3e%3c/defs%3e%3c/svg%3e";
// src/logos/kiro.svg
var kiro_default = "data:image/svg+xml,%3csvg%20xmlns='http://www.w3.org/2000/svg'%20viewBox='210%2080%20805%201030'%20fill='none'%20stroke='%23000'%20stroke-width='80'%20stroke-linejoin='round'%3e%3cpath%20d='M398.554%20818.914C316.315%201001.03%20491.477%201046.74%20620.672%20940.156C658.687%201059.66%20801.052%20970.473%20852.234%20877.795C964.787%20673.567%20919.318%20465.357%20907.64%20422.374C827.637%20129.443%20427.623%20128.946%20358.8%20423.865C342.651%20475.544%20342.402%20534.18%20333.458%20595.051C328.986%20625.86%20325.507%20645.488%20313.83%20677.785C306.873%20696.424%20297.68%20712.819%20282.773%20740.645C259.915%20783.881%20269.604%20867.113%20387.87%20823.883L399.051%20818.914H398.554Z'/%3e%3cpath%20fill='%23000'%20stroke='none'%20d='M636.123%20549.353C603.328%20549.353%20598.359%20510.097%20598.359%20486.742C598.359%20465.623%20602.086%20448.977%20609.293%20438.293C615.504%20428.852%20624.697%20424.131%20636.123%20424.131C647.555%20424.131%20657.492%20428.852%20664.447%20438.541C672.398%20449.474%20676.623%20466.12%20676.623%20486.742C676.623%20525.998%20661.471%20549.353%20636.375%20549.353H636.123Z'/%3e%3cpath%20fill='%23000'%20stroke='none'%20d='M771.24%20549.353C738.445%20549.353%20733.477%20510.097%20733.477%20486.742C733.477%20465.623%20737.203%20448.977%20744.41%20438.293C750.621%20428.852%20759.814%20424.131%20771.24%20424.131C782.672%20424.131%20792.609%20428.852%20799.564%20438.541C807.516%20449.474%20811.74%20466.12%20811.74%20486.742C811.74%20525.998%20796.588%20549.353%20771.492%20549.353H771.24Z'/%3e%3c/svg%3e";
// src/logos/openai.svg
var openai_default = "data:image/svg+xml,%3csvg%20xmlns='http://www.w3.org/2000/svg'%20viewBox='1.68%201.75%2016.65%2016.5'%3e%3cpath%20d='M11.248%2018.25q-.825%200-1.568-.314a4.3%204.3%200%200%201-1.32-.874%204%204%200%200%201-1.304.214%204%204%200%200%201-2.046-.544%204.27%204.27%200%200%201-1.518-1.485%204%204%200%200%201-.56-2.095q0-.48.131-1.04A4.4%204.4%200%200%201%202.04%2010.71a4.07%204.07%200%200%201%20.017-3.4%204.2%204.2%200%200%201%201.056-1.418%203.8%203.8%200%200%201%201.6-.842%203.9%203.9%200%200%201%20.76-1.683q.593-.759%201.451-1.188a4.04%204.04%200%200%201%201.832-.429q.825%200%201.567.313.742.314%201.32.875a4%204%200%200%201%201.304-.215q1.106%200%202.046.545a4.14%204.14%200%200%201%201.501%201.485q.578.941.578%202.095%200%20.48-.132%201.04.66.61%201.023%201.419.363.792.363%201.666%200%20.892-.38%201.717a4.3%204.3%200%200%201-1.072%201.435%203.8%203.8%200%200%201-1.584.825%203.8%203.8%200%200%201-.775%201.683%204.06%204.06%200%200%201-1.436%201.188%204.04%204.04%200%200%201-1.832.429m-4.076-2.062q.825%200%201.435-.347l3.103-1.782a.36.36%200%200%200%20.164-.313v-1.42L7.881%2014.62a.67.67%200%200%201-.726%200l-3.118-1.798a.5.5%200%200%201-.017.115v.198q0%20.841.396%201.551.413.693%201.139%201.089a3.2%203.2%200%200%200%201.617.412m.165-2.69a.4.4%200%200%200%20.181.05q.083%200%20.165-.05l1.238-.71-3.977-2.31a.7.7%200%200%201-.363-.643v-3.58q-.825.362-1.32%201.122a2.9%202.9%200%200%200-.495%201.65q0%20.809.413%201.55.412.743%201.072%201.123zm3.91%203.663q.875%200%201.585-.396a2.96%202.96%200%200%200%201.534-2.64v-3.564a.32.32%200%200%200-.165-.297l-1.254-.726v4.604a.7.7%200%200%201-.363.643l-3.119%201.799a3%203%200%200%200%201.783.577m.627-6.039V8.878L10.01%207.822%208.129%208.878v2.244l1.881%201.056zM7.057%205.859a.7.7%200%200%201%20.363-.644l3.119-1.798a3%203%200%200%200-1.782-.578q-.874%200-1.584.396A2.96%202.96%200%200%200%206.05%204.324a3.07%203.07%200%200%200-.396%201.551v3.547q0%20.199.165.314l1.237.726zm8.383%207.887q.825-.364%201.303-1.123.495-.758.495-1.65a3.15%203.15%200%200%200-.412-1.55q-.413-.743-1.073-1.123l-3.086-1.782q-.099-.065-.181-.049a.3.3%200%200%200-.165.05l-1.238.692%203.993%202.327a.6.6%200%200%201%20.264.264.64.64%200%200%201%20.1.363zm-3.317-8.382a.63.63%200%200%201%20.726%200l3.135%201.831v-.297q0-.792-.396-1.501a2.86%202.86%200%200%200-1.105-1.155q-.71-.43-1.65-.43-.825%200-1.436.347L8.294%205.941a.36.36%200%200%200-.165.314v1.418z'/%3e%3c/svg%3e";
// src/logos/opencode.svg
var opencode_default = "data:image/svg+xml,%3csvg%20role='img'%20viewBox='0%200%2024%2024'%20xmlns='http://www.w3.org/2000/svg'%3e%3ctitle%3eOpenCode%3c/title%3e%3cpath%20d='M22%2024H2V0h20zM17%204.8H7v14.4h10z'/%3e%3c/svg%3e";
// src/logos/pi.svg
var pi_default = "data:image/svg+xml,%3csvg%20role='img'%20viewBox='0%200%2024%2024'%20xmlns='http://www.w3.org/2000/svg'%3e%3ctitle%3ePi%3c/title%3e%3cpath%20d='M0%200v24h6v-6h6v-6H6V6h6v6h6V0Zm18%2012v12h6V12Z'/%3e%3c/svg%3e";
// src/harnesses.tsx
/** Display names as the host's acpBackendName gives them; Kiro Agent and Kiro CLI share one card. */
var NAMES = {
	kiro: "Kiro",
	claude: "Claude Code",
	codex: "Codex",
	copilot: "GitHub Copilot",
	antigravity: "Google Antigravity",
	opencode: "OpenCode",
	deepseek: "DeepSeek",
	goose: "Goose",
	pi: "Pi",
	strands: "Strands",
	mimocode: "MiMo Code"
};
/** Card order: the harnesses that report plan windows first. */
var ORDER = [
	"kiro",
	"claude",
	"codex",
	"copilot",
	"antigravity",
	"opencode"
];
/** The CLI a person runs to refresh an expired sign-in. */
var CLI = {
	antigravity: "agy",
	codex: "codex",
	claude: "claude",
	kiro: "kiro-cli",
	copilot: "copilot"
};
/** Harnesses whose plan windows this app reads. */
var READS_QUOTA = /* @__PURE__ */ new Set([
	"kiro",
	"codex",
	"antigravity"
]);
/** Harnesses that bill in Kiro credits rather than dollars. */
var BILLS_CREDITS = /* @__PURE__ */ new Set(["kiro"]);
var MARKS = {
	kiro: kiro_default,
	claude: claude_default,
	codex: openai_default,
	copilot: copilot_default,
	deepseek: deepseek_default,
	goose: goose_default,
	opencode: opencode_default,
	pi: pi_default
};
function harnessName(id) {
	return NAMES[id] ?? id;
}
/** The host's backend ids, folded the way the summary folds them (kas and kiro are one Kiro account). */
function harnessGroup(id) {
	return id === "kas" ? "kiro" : id;
}
function HarnessLogo({ id, size = 14 }) {
	const url = MARKS[id];
	if (!url) return /* @__PURE__ */ jsx(Boxes, {
		size,
		"aria-hidden": "true"
	});
	return /* @__PURE__ */ jsx("span", {
		"aria-hidden": "true",
		className: "hu-mark",
		style: {
			width: size,
			height: size,
			WebkitMaskImage: `url("${url}")`,
			maskImage: `url("${url}")`
		}
	});
}
// src/styles.ts
var CSS = `
.hu-root { display:flex; flex-direction:column; flex:1; min-height:0; overflow-y:auto; }
.hu-body { display:flex; flex-direction:column; gap:16px; padding:0 24px 24px; }
.hu-stats { display:grid; grid-template-columns:repeat(3, minmax(0, 1fr)); gap:16px; }
@media (max-width: 720px) { .hu-stats { grid-template-columns:minmax(0, 1fr); } }
.hu-table { margin:0 !important; }
.hu-cols { display:grid; grid-template-columns:minmax(0, 1fr) 128px 192px 112px 128px 96px; }
@media (max-width: 900px) { .hu-cols { grid-template-columns:minmax(0, 1fr) 0 160px 96px 112px 80px; } .hu-cols > :nth-child(2) { display:none; } }
.hu-head { border-bottom:1px solid var(--border); }
.hu-head > span { padding:8px 10px; color:var(--muted); font-size:12px; line-height:16px; text-transform:uppercase; letter-spacing:.04em; font-weight:500; }
.hu-row { border-bottom:1px solid var(--border); }
.hu-row:last-child { border-bottom:0; }
.hu-summary { width:100%; padding:0; border:0; background:none; font:inherit; color:inherit; text-align:left; cursor:pointer; }
.hu-summary:focus-visible { outline:2px solid var(--ring); outline-offset:-2px; border-radius:var(--radius-sm, 6px); }
.hu-cell { display:flex; align-items:center; gap:6px; min-width:0; padding:8px 10px; font-size:14px; line-height:20px; color:var(--text); }
.hu-name-cell { gap:8px; }
.hu-name { font-weight:500; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.hu-chevron { color:var(--muted); flex-shrink:0; transition:transform .15s; }
.hu-chevron.is-open { transform:rotate(90deg); }
@media (prefers-reduced-motion: reduce) { .hu-chevron { transition:none; } }
.hu-title-mark { display:inline-flex; color:var(--muted); flex-shrink:0; }
.hu-mark { display:inline-block; flex-shrink:0; background-color:currentColor; -webkit-mask-size:contain; mask-size:contain; -webkit-mask-repeat:no-repeat; mask-repeat:no-repeat; -webkit-mask-position:center; mask-position:center; }
.hu-num { font-family:var(--mono); font-size:13px; font-variant-numeric:tabular-nums; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
.hu-quota { align-items:baseline; }
.hu-quota-value { font-family:var(--mono); font-size:12px; font-variant-numeric:tabular-nums; white-space:nowrap; }
.hu-quiet { font-size:12px; color:var(--muted); white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
.hu-danger { font-size:12px; color:var(--danger-text, var(--danger)); white-space:nowrap; }
.hu-skel { height:16px; width:48px; border-radius:4px; }
.hu-skel-wide { height:16px; width:112px; border-radius:4px; }
.hu-tone-muted { color:var(--muted); }
.hu-tone-warn { color:var(--warn); }
.hu-tone-danger { color:var(--danger); }
.hu-detail { display:flex; flex-direction:column; gap:16px; padding:0 10px 16px 32px; }
.hu-detail-windows { display:flex; flex-wrap:wrap; gap:8px 24px; }
.hu-window { display:flex; flex-direction:column; gap:4px; width:320px; max-width:100%; font-size:12px; line-height:20px; }
.hu-window-head { display:flex; align-items:baseline; justify-content:space-between; gap:12px; }
.hu-window-label { color:var(--muted); }
.hu-window-value { font-family:var(--mono); font-variant-numeric:tabular-nums; }
.hu-reset { font-size:11px; line-height:16px; color:var(--muted); }
.hu-message { font-size:12px; line-height:20px; color:var(--muted); margin:0; }
.hu-chart-title { font-size:13px; line-height:20px; font-weight:500; color:var(--text); }
.hu-chart { display:flex; flex-direction:column; gap:8px; }
.hu-chart-body { display:flex; gap:8px; }
.hu-yaxis { width:40px; height:160px; flex-shrink:0; display:flex; flex-direction:column; justify-content:space-between; align-items:flex-end; font-size:10px; line-height:16px; color:var(--muted); font-variant-numeric:tabular-nums; }
.hu-plot { position:relative; flex:1; min-width:0; height:160px; display:flex; align-items:flex-end; justify-content:space-between; gap:2px; }
.hu-plot.is-few { gap:12px; }
.hu-gridlines { position:absolute; inset:0; display:flex; flex-direction:column; justify-content:space-between; pointer-events:none; }
.hu-gridlines > span { height:1px; background:var(--border); }
.hu-bar { position:relative; flex:1; max-width:32px; height:100%; display:flex; flex-direction:column; justify-content:flex-end; }
.hu-bar:hover { opacity:.82; }
.hu-xlabels { display:flex; justify-content:space-between; padding-left:48px; font-size:10px; line-height:16px; color:var(--muted); }
.hu-legend { display:flex; flex-wrap:wrap; gap:4px 16px; padding-left:48px; font-size:12px; line-height:20px; }
.hu-legend > span { display:inline-flex; align-items:center; gap:6px; min-width:0; }
.hu-swatch { width:12px; height:12px; border-radius:2px; flex-shrink:0; }
.hu-legend-name { color:var(--text); max-width:40ch; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.hu-legend-value { color:var(--muted); font-variant-numeric:tabular-nums; }
.hu-center { flex:1; display:flex; flex-direction:column; align-items:center; justify-content:center; gap:12px; padding:48px 0; }
`;
// src/Chart.tsx
/** Categorical colours by model rank (the host's --tile-* tokens); Other is gray. */
var TONES = [
	"var(--tile-blue)",
	"var(--tile-red)",
	"var(--tile-green)",
	"var(--tile-orange)",
	"var(--tile-purple)",
	"var(--tile-teal)",
	"var(--tile-pink)"
];
var OTHER = "var(--tile-gray)";
var MAX_LABELS = 7;
/** The next round number at or above *value*, as Usage Lens's charts.tsx picks its axis top. */
function niceCeil(value) {
	if (value <= 0) return 1;
	const magnitude = 10 ** Math.floor(Math.log10(value));
	const scaled = value / magnitude;
	return (scaled <= 1 ? 1 : scaled <= 2 ? 2 : scaled <= 5 ? 5 : 10) * magnitude;
}
function chartTitle(chart) {
	return `${chart.metric === "credits" ? "Credits" : "Tokens"} by model \u00b7 ${chart.bucket === "hour" ? "hourly" : "daily"}`;
}
function labelText(chart, raw) {
	return chart.bucket === "hour" ? `${raw}h` : fmtDay(raw);
}
/** Time on x, one stacked bar per bucket, one colour per model (Usage Lens StackedBars, drawn with HTML boxes). */
function ModelChart({ chart }) {
	const fmt = chart.metric === "credits" ? fmtCredits : fmtCompact;
	const totals = chart.labels.map((_, i) => chart.layers.reduce((sum, layer) => sum + (layer.values[i] ?? 0), 0));
	const top = niceCeil(Math.max(0, ...totals));
	const ticks = [
		1,
		.75,
		.5,
		.25,
		0
	].map((f) => top * f);
	const colour = (index, other) => other ? OTHER : TONES[index % TONES.length];
	const stride = Math.max(1, Math.ceil(chart.labels.length / MAX_LABELS));
	const shown = chart.labels.filter((_, i) => i % stride === 0 || i === chart.labels.length - 1);
	if (chart.layers.length === 0) return /* @__PURE__ */ jsx("p", {
		className: "hu-message",
		children: "No reading yet"
	});
	return /* @__PURE__ */ jsxs("div", {
		className: "hu-chart",
		children: [
			/* @__PURE__ */ jsxs("div", {
				className: "hu-chart-body",
				children: [/* @__PURE__ */ jsx("div", {
					className: "hu-yaxis",
					"aria-hidden": "true",
					children: ticks.map((t) => /* @__PURE__ */ jsx("span", { children: fmt(t) }, t))
				}), /* @__PURE__ */ jsxs("div", {
					className: `hu-plot${chart.labels.length <= 7 ? " is-few" : ""}`,
					role: "img",
					"aria-label": chartTitle(chart),
					children: [/* @__PURE__ */ jsx("div", {
						className: "hu-gridlines",
						"aria-hidden": "true",
						children: ticks.map((t) => /* @__PURE__ */ jsx("span", {}, t))
					}), chart.labels.map((raw, i) => /* @__PURE__ */ jsx("div", {
						className: "hu-bar",
						title: `${labelText(chart, raw)} \u00b7 ${fmt(totals[i])}`,
						children: chart.layers.map((layer, k) => {
							const value = layer.values[i] ?? 0;
							if (value <= 0) return null;
							return /* @__PURE__ */ jsx("div", { style: {
								height: `${value / top * 100}%`,
								background: colour(k, layer.other)
							} }, layer.model);
						}).reverse()
					}, raw))]
				})]
			}),
			/* @__PURE__ */ jsx("div", {
				className: "hu-xlabels",
				"aria-hidden": "true",
				children: shown.map((raw) => /* @__PURE__ */ jsx("span", { children: labelText(chart, raw) }, raw))
			}),
			/* @__PURE__ */ jsx("div", {
				className: "hu-legend",
				children: chart.layers.map((layer, k) => /* @__PURE__ */ jsxs("span", { children: [
					/* @__PURE__ */ jsx("span", {
						className: "hu-swatch",
						style: { background: colour(k, layer.other) }
					}),
					/* @__PURE__ */ jsx("span", {
						className: "hu-legend-name",
						children: layer.model === "auto" ? "Auto — backend chose, no id reported" : layer.model
					}),
					/* @__PURE__ */ jsx("span", {
						className: "hu-legend-value",
						children: fmt(layer.total)
					})
				] }, layer.model))
			})
		]
	});
}
// src/Rows.tsx
var EM_DASH = "—";
var COLUMNS = [
	"Harness",
	"Plan",
	"Quota",
	"Tokens",
	"Spend",
	"Sessions"
];
function WindowRow({ w }) {
	const tone = w.stale ? "muted" : usedTone(w.usedPercent);
	const left = Math.max(0, 100 - w.usedPercent);
	const reset = w.resetsAt != null ? `Resets ${fmtDateTime(w.resetsAt)}` : w.resetsText ? `Resets ${w.resetsText}` : "The provider did not report a reset time.";
	return /* @__PURE__ */ jsxs("div", {
		className: "hu-window",
		children: [/* @__PURE__ */ jsxs("div", {
			className: "hu-window-head",
			children: [/* @__PURE__ */ jsx("span", {
				className: "hu-window-label",
				children: w.label
			}), /* @__PURE__ */ jsx("span", {
				className: `hu-window-value hu-tone-${tone}`,
				children: w.stale ? EM_DASH : `${fmtShare(w.usedPercent)} used \u00b7 ${fmtShare(left)} left`
			})]
		}), /* @__PURE__ */ jsx("div", {
			className: "hu-reset",
			children: reset
		})]
	});
}
/** The window with the least left: what the collapsed row shows. */
function tightest(windows) {
	const live = windows.filter((w) => !w.stale);
	return live.length ? live.reduce((a, b) => b.usedPercent > a.usedPercent ? b : a) : null;
}
function QuotaCell({ quota }) {
	if (quota.kind === "loading") return /* @__PURE__ */ jsx(Skeleton, { className: "hu-skel-wide" });
	if (quota.kind === "windows") {
		const w = tightest(quota.windows);
		if (!w) return /* @__PURE__ */ jsx("span", {
			className: "hu-quiet",
			children: EM_DASH
		});
		return /* @__PURE__ */ jsxs(Fragment, { children: [/* @__PURE__ */ jsxs("span", {
			className: `hu-quota-value hu-tone-${usedTone(w.usedPercent)}`,
			children: [fmtShare(Math.max(0, 100 - w.usedPercent)), " left"]
		}), /* @__PURE__ */ jsx("span", {
			className: "hu-quiet",
			children: w.label
		})] });
	}
	if (quota.kind === "signed_out") return /* @__PURE__ */ jsx("span", {
		className: "hu-danger",
		children: "Sign-in expired"
	});
	return /* @__PURE__ */ jsx("span", {
		className: "hu-quiet",
		children: quota.kind === "no_limits" ? "No plan limits" : "No reading yet"
	});
}
function tokensText(u, id) {
	if (!u) return fmtCompact(0);
	if (BILLS_CREDITS.has(id) && u.tokens.total === 0) return EM_DASH;
	return fmtCompact(u.tokens.total);
}
function spendText(u, id) {
	if (BILLS_CREDITS.has(id)) return `${fmtCredits(u?.credits ?? 0)} credits`;
	if (u && u.cost === 0 && u.tokens.total > 0) return EM_DASH;
	return fmtUsd(u?.cost ?? 0);
}
function Detail({ id, usage, quota }) {
	const message = quota.kind === "signed_out" ? `Sign-in expired. Run ${CLI[id] ?? id} once to refresh it.` : quota.kind === "no_limits" ? "This harness reports no plan limits." : quota.kind === "no_reading" ? "No reading yet" : null;
	return /* @__PURE__ */ jsxs("div", {
		className: "hu-detail",
		children: [quota.kind === "windows" ? /* @__PURE__ */ jsx("div", {
			className: "hu-detail-windows",
			children: quota.windows.map((w) => /* @__PURE__ */ jsx(WindowRow, { w }, w.label))
		}) : message && /* @__PURE__ */ jsx("p", {
			className: "hu-message",
			children: message
		}), usage?.chart && /* @__PURE__ */ jsxs(Fragment, { children: [/* @__PURE__ */ jsx("div", {
			className: "hu-chart-title",
			children: chartTitle(usage.chart)
		}), /* @__PURE__ */ jsx(ModelChart, { chart: usage.chart })] })]
	});
}
function HarnessRow({ id, usage, quota, plan, loading, open, onToggle }) {
	const name = harnessName(id);
	const detailId = `hu-detail-${id}`;
	const cell = (text, mono = true) => loading ? /* @__PURE__ */ jsx(Skeleton, { className: "hu-skel" }) : /* @__PURE__ */ jsx("span", {
		className: mono ? "hu-num" : void 0,
		children: text
	});
	return /* @__PURE__ */ jsxs("div", {
		className: "hu-row",
		children: [/* @__PURE__ */ jsxs("button", {
			type: "button",
			className: "hu-summary hu-cols",
			"aria-expanded": open,
			"aria-controls": detailId,
			onClick: onToggle,
			children: [
				/* @__PURE__ */ jsxs("span", {
					className: "hu-cell hu-name-cell",
					children: [
						/* @__PURE__ */ jsx(ChevronRight, {
							size: 14,
							"aria-hidden": "true",
							className: `hu-chevron${open ? " is-open" : ""}`
						}),
						/* @__PURE__ */ jsx("span", {
							className: "hu-title-mark",
							children: /* @__PURE__ */ jsx(HarnessLogo, { id })
						}),
						/* @__PURE__ */ jsx("span", {
							className: "hu-name",
							children: name
						})
					]
				}),
				/* @__PURE__ */ jsx("span", {
					className: "hu-cell",
					children: cell(plan || EM_DASH, false)
				}),
				/* @__PURE__ */ jsx("span", {
					className: "hu-cell hu-quota",
					children: loading ? /* @__PURE__ */ jsx(Skeleton, { className: "hu-skel-wide" }) : /* @__PURE__ */ jsx(QuotaCell, { quota })
				}),
				/* @__PURE__ */ jsx("span", {
					className: "hu-cell",
					children: cell(tokensText(usage, id))
				}),
				/* @__PURE__ */ jsx("span", {
					className: "hu-cell",
					children: cell(spendText(usage, id))
				}),
				/* @__PURE__ */ jsx("span", {
					className: "hu-cell",
					children: cell(fmtNumber(usage?.sessions ?? 0))
				})
			]
		}), open && !loading && /* @__PURE__ */ jsx("div", {
			id: detailId,
			children: /* @__PURE__ */ jsx(Detail, {
				id,
				usage,
				quota
			})
		})]
	});
}
// src/index.tsx
var RANGES = [
	{
		key: "today",
		label: "Today"
	},
	{
		key: "week",
		label: "Weekly"
	},
	{
		key: "month",
		label: "Monthly"
	},
	{
		key: "cycle",
		label: "Current cycle"
	}
];
var SUBTITLE = "The usage windows that each agent provider reports for your account. The token totals come from each harness’s own logs on this machine and from the turns Crew ran.";
function message(err) {
	return err instanceof Error ? err.message : String(err);
}
function UsagePage() {
	const api = useAppApi();
	const navigate = useNavigate();
	const [range, setRange] = useState("today");
	const [open, setOpen] = useState(() => /* @__PURE__ */ new Set());
	const toggle = (id) => setOpen((prev) => {
		const next = new Set(prev);
		if (next.has(id)) next.delete(id);
		else next.add(id);
		return next;
	});
	const [summary, setSummary] = useState(null);
	const [summaryErr, setSummaryErr] = useState("");
	const [backends, setBackends] = useState(null);
	const [kiro, setKiro] = useState(void 0);
	const [codex, setCodex] = useState(void 0);
	const [agy, setAgy] = useState(void 0);
	const [refreshing, setRefreshing] = useState(false);
	const loadSummary = useCallback(async (r) => {
		try {
			setSummaryErr("");
			setSummary(await api.get(`${BASE}/summary?range=${r}`));
		} catch (err) {
			setSummaryErr(message(err));
		}
	}, [api]);
	const loadQuotas = useCallback(async (force) => {
		const backendsP = api.get("/api/acp-backends").then((b) => setBackends(b.backends ?? [])).catch(() => setBackends([]));
		const kiroP = api.get("/api/usage/kiro").then(setKiro).catch(() => setKiro(null));
		const codexP = api.get(`${BASE}/quota/codex${force ? "?force=1" : ""}`).then(setCodex).catch(() => setCodex(null));
		const agyP = api.get(`${BASE}/quota/antigravity${force ? "?force=1" : ""}`).then(setAgy).catch(() => setAgy(null));
		await Promise.all([
			backendsP,
			kiroP,
			codexP,
			agyP
		]);
	}, [api]);
	useEffect(() => {
		loadQuotas(false);
	}, [loadQuotas]);
	useEffect(() => {
		setSummary(null);
		loadSummary(range);
	}, [range, loadSummary]);
	const refresh = async () => {
		setRefreshing(true);
		setAgy(void 0);
		setCodex(void 0);
		await Promise.all([loadSummary(range), loadQuotas(true)]);
		setRefreshing(false);
	};
	const usageById = useMemo(() => new Map((summary?.harnesses ?? []).map((h) => [h.id, h])), [summary]);
	const ids = useMemo(() => {
		if (!backends) return null;
		const set = /* @__PURE__ */ new Set();
		for (const b of backends) if (b.installed === "installed") set.add(harnessGroup(b.id));
		for (const h of summary?.harnesses ?? []) set.add(h.id);
		const rank = (id) => {
			const i = ORDER.indexOf(id);
			return i < 0 ? ORDER.length : i;
		};
		return [...set].sort((a, b) => rank(a) - rank(b) || harnessName(a).localeCompare(harnessName(b)));
	}, [backends, summary]);
	const quotaFor = (id) => {
		if (!READS_QUOTA.has(id)) return { kind: "no_limits" };
		if (id === "kiro") {
			if (kiro === void 0) return { kind: "loading" };
			const w = kiroWindows(kiro?.billing);
			return w && w.length ? {
				kind: "windows",
				windows: w
			} : { kind: "no_reading" };
		}
		if (id === "codex") {
			if (codex === void 0) return { kind: "loading" };
			if (codex?.state === "ok") return {
				kind: "windows",
				windows: codex.windows.map((w) => ({
					label: w.label,
					usedPercent: w.used_percent,
					resetsAt: w.resets_at
				}))
			};
			if (codex?.state === "no_windows") return { kind: "no_limits" };
			if (kiro === void 0) return { kind: "loading" };
			const w = codexWindows(kiro?.codex);
			if (w === null) return { kind: "no_reading" };
			return w.length ? {
				kind: "windows",
				windows: w
			} : { kind: "no_limits" };
		}
		if (agy === void 0) return { kind: "loading" };
		if (agy?.state === "signed_out") return { kind: "signed_out" };
		if (agy?.state === "no_windows") return { kind: "no_limits" };
		if (agy?.state === "ok") return {
			kind: "windows",
			windows: agy.windows.map((w) => ({
				label: w.label,
				usedPercent: w.used_percent,
				resetsAt: w.resets_at
			}))
		};
		return { kind: "no_reading" };
	};
	const planFor = (id) => id === "kiro" ? kiro?.billing?.plan ?? null : id === "codex" ? codex?.plan ?? null : null;
	const totals = useMemo(() => {
		if (!summary) return null;
		let tokens = 0, cost = 0, sessions = 0;
		for (const h of summary.harnesses) {
			tokens += h.tokens.total;
			cost += h.cost;
			sessions += h.sessions;
		}
		return {
			tokens,
			cost,
			sessions
		};
	}, [summary]);
	return /* @__PURE__ */ jsxs("div", {
		className: "hu-root",
		children: [
			/* @__PURE__ */ jsx("style", { children: CSS }),
			/* @__PURE__ */ jsx(PageHeader, {
				title: "Harness Quotas",
				subtitle: SUBTITLE,
				actions: /* @__PURE__ */ jsxs(Fragment, { children: [/* @__PURE__ */ jsx(SegmentedControl, {
					segments: RANGES,
					value: range,
					onChange: setRange,
					ariaLabel: "Range",
					layoutId: "harness-usage-range",
					collapse: false
				}), /* @__PURE__ */ jsx(Btn, {
					onClick: () => {
						refresh();
					},
					busy: refreshing,
					disabled: refreshing,
					children: "Refresh"
				})] })
			}),
			/* @__PURE__ */ jsxs("div", {
				className: "hu-body",
				children: [/* @__PURE__ */ jsx(ErrorNotice, {
					title: "Could not load usage",
					message: summaryErr
				}), ids && ids.length === 0 && summary ? /* @__PURE__ */ jsx("div", {
					className: "hu-center",
					children: /* @__PURE__ */ jsx(EmptyState, {
						icon: /* @__PURE__ */ jsx(Inbox, { size: 40 }),
						title: "No harness connected",
						subtitle: "Connect an agent harness in Settings to see its usage here.",
						action: /* @__PURE__ */ jsx(Btn, {
							primary: true,
							onClick: () => navigate("/settings/agent"),
							children: "Open Agent Harness settings"
						})
					})
				}) : /* @__PURE__ */ jsxs(Fragment, { children: [/* @__PURE__ */ jsxs("div", {
					className: "hu-stats",
					children: [
						/* @__PURE__ */ jsx(StatCard, {
							label: "Total tokens",
							value: totals ? fmtCompact(totals.tokens) : null
						}),
						/* @__PURE__ */ jsx(StatCard, {
							label: "Total cost",
							value: totals ? fmtUsd(totals.cost) : null
						}),
						/* @__PURE__ */ jsx(StatCard, {
							label: "Sessions",
							value: totals ? fmtNumber(totals.sessions) : null
						})
					]
				}), /* @__PURE__ */ jsxs(Card, {
					className: "hu-table",
					children: [/* @__PURE__ */ jsx("div", {
						className: "hu-cols hu-head",
						role: "presentation",
						children: COLUMNS.map((c) => /* @__PURE__ */ jsx("span", { children: c }, c))
					}), (ids ?? []).map((id) => /* @__PURE__ */ jsx(HarnessRow, {
						id,
						usage: usageById.get(id),
						quota: quotaFor(id),
						plan: planFor(id),
						loading: !summary,
						open: open.has(id),
						onToggle: () => toggle(id)
					}, id))]
				})] })]
			})
		]
	});
}
export { UsagePage as default };
