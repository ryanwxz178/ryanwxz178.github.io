// The library, the client-side editors and the exported MCP service use the same original recipes.
// Only public recipe IDs can travel across pages. A visitor's input stays in the current form.
(() => {
'use strict';
const en = document.documentElement.lang === 'en';
const groups = (en ? 'Writing|Product|Visuals|Engineering|Office & data|Learning' : '内容创作|产品商业|视觉影像|开发工程|办公数据|学习成长').split('|');
const prompts = [], skills = [], servers = [];
const fields = (zh, eng) => (en ? eng : zh).split('|');
function prompt(id, group, zh, eng) {
  const [title, brief, method, sample] = fields(zh,eng);
  prompts.push({id, group, title, brief, method, sample});
}

prompt('video-hook',0,
 '短视频黄金开场|把一个选题写成可实拍的短视频脚本。|先给一个反常识画面、一个提问和一个行动开场，各写出头三秒的镜头与原话。挑最能被现场画面证明的一版，按秒列出景别、动作、旁白、字幕和收音。标出可删的一镜，并核对总时长和结尾对开场的回应。|30 秒，手机俯拍。让新手看懂普通回形针怎样固定桌边的充电线。',
 'Short video hooks|Turn a topic into a short script that can be filmed.|Draft three first shots lasting three seconds each, using a surprise, a question and an action. Give the exact opening line for each. Choose the claim easiest to demonstrate on camera. Time each shot with framing, motion, voice, captions and sound. Flag one optional cut and verify the duration and payoff.|30 seconds, overhead phone camera. Show beginners how a paper clip keeps a charging cable on a desk.');
prompt('social-note',0,
 '小红书体验笔记|把使用记录写成有证据的体验笔记。|先区分亲历、推测和缺失信息。围绕一个具体使用场景写标题、首图文案和正文，保留一次不顺利的经历。结尾列适合与不适合的人。给每个效果陈述附原始依据，删掉没有依据的比较级。|通勤两周试了折叠水杯，省了背包侧袋，但单手拧盖容易洒。只用这段记录。',
 'First-hand social review|Shape a usage log into a credible social post.|Separate observed details, assumptions and gaps. Write a headline, cover line and post around one moment, retaining a drawback. Finish with who benefits and who should skip it. Trace every performance claim to the supplied log and cut unsupported comparisons.|Two weeks commuting with a folding cup saved bag space. Opening it one-handed caused spills. Use only this note.');
prompt('voice-editor',0,
 '改掉 AI 腔|保留作者口吻，删去空泛的套话。|标出三处可以换成具体动作的抽象表达。保持人名、数值、时间和不确定性，先给可直接使用的改稿，再列原句、改动意图和可能的语义损失。缺少细节处留问题给作者。|原文「我们积极推进体验升级，已将结账步骤从五步缩减为三步，预计下月开放。」用于应用更新说明。',
 'Plain-language edit|Remove filler while preserving the author’s voice.|Identify up to three abstractions that could become actions. Keep names, figures, timing and uncertainty intact. Give the clean copy first, then list the original phrases, reasons for edits and possible meaning lost. Ask for missing detail.|Edit for an app update. “Our proactive experience enhancement has reduced checkout from five steps to three, with rollout expected next month.”');
prompt('story-turn',0,
 '微小说反转|让一个日常物件推动故事转折。|先确定主角想要什么、隐瞒什么。写三场戏，让同一物件先像装饰、再像证据、最后改变读者理解。结尾用动作收束，另附两条伏笔的回收位置，排除凭空出现的关键人物。|邻里旧书交换会，一张过期的车票，600 字以内，温暖结尾。',
 'Twist ending|Use an ordinary object to turn a short story.|Decide what the protagonist wants and conceals. Write three scenes in which the object moves from decoration to evidence to a new interpretation. End on an action. Afterwards map two clues to their payoffs. Introduce all essential characters early.|A book swap, an expired train ticket and a warm ending. Under 400 words.');
prompt('podcast',0,
 '播客追问地图|为访谈设计能引出具体故事的问题。|以一次决定为主线，把开场、转折和复盘分配到时间轴。每题补一条遇到空泛回答时的追问和一条遇到具体事实时的追问，写出可跳过的问题，标明录前要核实的内容。|25 分钟访谈一位从大公司回乡开面包店的人，关注第一笔订单。',
 'Interview follow-ups|Design questions that lead to specific stories.|Anchor the interview to a decision. Budget time for context, a turning point and reflection. For each question include one follow-up for a vague answer and another for a concrete fact. Mark optional questions and items to verify before recording.|Interview a baker who left a corporate job for a village shop. Focus on the first order. 25 minutes.');
prompt('newsletter',0,
 '一页深度简报|从多条材料提炼一份有出处的简报。|给材料编号，找出相互印证、冲突及仅一方声称的内容。用一个判断开篇，按事实、影响、待验证问题展开。每个数字后标材料编号，并给出若哪条证据变化就要改写结论。|材料一「试用申请本周 80，上周 50」。材料二「本周有 25 份重复提交，上周未去重」。',
 'One-page briefing|Distil several sources into an attributable brief.|Number sources. Locate agreements, conflicts and single-source claims. Open with a judgement, then facts, impact and open questions. Cite a source number for each figure and state what evidence would change the conclusion.|Note A reports 80 trials this week and 50 last week. Note B flags 25 duplicates this week. Last week was not deduplicated.');

prompt('idea-test',1,
 '创业点子压力测试|用低成本实验检验需求是否存在。|挑出一条失败就会推翻方案的假设，描述用户现在如何解决。设计两天内可做的人工服务实验，给出招募原话、要观察的行为、样本局限和事先约定的继续或停止条件。把假定阈值明确标为建议。|想在园区做共享雨伞，预算 300 元，只有一个人，不能先采购设备。',
 'Startup stress test|Test a demand assumption with a low-cost experiment.|Pick one assumption that could sink the idea. Describe the current workaround. Design a two-day manual trial with a recruitment script, observable commitment, sampling limits and advance stop or continue criteria. Label proposed thresholds as assumptions.|A shared umbrella service at an office park. One person, 300 yuan, no equipment purchases yet.');
prompt('landing',1,
 '首屏转化文案|写清目标用户、使用动作和可见收益。|各写一版从麻烦切入和从结果切入的首屏。每版包含标题、副标题、按钮原话、按钮后出现的具体状态以及一条解除顾虑的说明。删掉不可核实的承诺，给出区分两版的单一指标。|面向社团财务的浏览器账单合并工具，免费、不上传文件，允许先体验样例。',
 'Landing page copy|Show the intended user, action and observable benefit.|Draft two hero sections, one led by a problem and the other by a result. Include headline, subheading, button label, exact next state and one reassurance. Remove unverifiable promises and pick a single comparison metric.|A free browser tool that merges receipts for club treasurers. Files stay local and a sample is available.');
prompt('pricing',1,
 '定价方案推演|从使用频率与交付成本拆分套餐。|先列已知成本、待测成本和可能的付费触点。做两套按不同价值单位定价的方案，各算低中高使用量下的单位贡献，展示公式。标出最容易亏损的用法和访谈中能验证价格的一个问题。|团队校对工具，每次处理成本 0.2 元，用户每月约 20 至 300 次，固定成本未知。',
 'Pricing scenarios|Compare plans using frequency and delivery costs.|Separate known costs, missing inputs and willingness-to-pay signals. Propose two pricing units. Show contribution formulas at low, medium and high usage. Identify loss-prone behaviour and a question that tests the price.|Team proofreading costs 0.20 per run. Customers run 20 to 300 checks a month. Fixed costs unknown.');
prompt('prd',1,
 '一句话写 PRD|把功能想法写成可验收的需求。|从用户第一次打开到完成目标画出文字流程。列出空态、失败、重试、取消和重复提交的表现。给每项核心行为配前提、操作和可见结果，最后列本轮不做的功能与尚未决定的取舍。|给离线图片拼接工具增加拖动排序，手机和桌面都要用。',
 'Idea to PRD|Turn a feature idea into testable requirements.|Trace the first visit through completion. Describe empty, failure, retry, cancellation and duplicate-submit states. Give a precondition, action and visible outcome for each core behaviour. Close with exclusions and unresolved trade-offs.|Add drag reordering to an offline image joiner on mobile and desktop.');
prompt('competitive',1,
 '竞品差异地图|比较一个任务在多个产品里的真实路径。|用同一输入、完成条件和设备比较各选项。逐步标出等待、注册、付费和导出限制，将未测项留空。区分证据与推断，选一处可改差距，写成可以在原型上验证的测试。|导出一份带批注的 PDF。甲需登录、可批量，乙免登录、每次一份。均未测试手机。',
 'Competitor journey map|Compare a single job across products.|Hold input, device and success criteria constant. Map waits, sign-in, payment and export limits. Mark untested cells explicitly. Separate evidence from inference and turn one gap into a prototype test.|Export an annotated PDF. A requires sign-in and supports batches. B works anonymously one file at a time. Mobile untested.');
prompt('client-scope',1,
 '客户需求拆单|把含糊的委托拆成可交付的小单。|把需求拆成可验收成果、依赖客户提供的资料和容易被默认包含的额外工作。给最小交付版和扩展版，明确修改轮次的计法、交接格式及三条优先澄清的问题，未知工时保留区间。|客户说「下周帮咖啡节做套宣传物料」，已知要线上海报和摊位桌牌。',
 'Scope a client project|Break a vague commission into deliverables.|Separate accepted outputs, client inputs and extras people might assume are included. Offer a minimal and an extended scope. Define a revision round, handoff formats and three priority questions. Keep uncertain effort as ranges.|A coffee fair needs promotional material next week, including an online poster and stall signs.');

prompt('product-shot',2,
 '商品摄影布光|写出能复拍的静物摄影方案和生图指令。|锁定产品轮廓、材质和标签。按钟点方位写主光、反光板、背景距离和相机高度。给正面主图与使用场景两条独立提示词，说明高光要落在哪里、如何避开文字，并列检查失真和多余物件的清单。|磨砂琥珀色香水瓶，奶白标签，4∶5 竖版，晨光质感。',
 'Product photo lighting|Create a reproducible still-life setup and image prompts.|Lock silhouette, material and label. Specify light and reflector positions on a clock face, background distance and camera height. Write separate hero and lifestyle prompts. Place highlights clear of lettering. Check for distortion and stray props.|Frosted amber perfume bottle with cream label. 4∶5 portrait in morning light.');
prompt('storyboard',2,
 '电影感分镜|把一个动作拆成连续、可剪辑的镜头。|设定空间轴线、人物朝向、光源和道具初始位置。逐镜写入画、出画、焦距感、运镜、时长和下镜的动作衔接。每镜给一条独立视频生成指令，复用相同人物描述。用连续性表核对左右手、视线和道具。|12 秒。雨停后，穿黄色雨衣的邮递员在蓝色门前取出一封信，轻敲两下。',
 'Cinematic storyboard|Split a physical action into continuous shots.|Fix the axis, facing direction, light and initial props. For each shot specify entry, exit, lens feel, movement, duration and action match. Write a standalone video prompt per shot with identical character descriptors. Check hand, gaze and prop continuity.|12 seconds after rain. A courier in a yellow coat takes out a letter at a blue door and knocks twice.');
prompt('poster',2,
 '活动海报版式|为真实文案预留文字区和视觉重心。|先照录标题、地点与日期。给两种构图，用画幅百分比定位主视觉、标题、安全边和报名信息。分别输出无字底图生成词、排字说明和缩略图检查点，禁止改写活动信息。|海边旧书夜市，8 月 9 日 18 点，西栈桥。3∶4，复古丝网印刷。',
 'Event poster layout|Reserve type space and establish a focal point.|Transcribe title, place and date first. Give two compositions with percentage positions for the subject, title, safe area and sign-up details. Separate background-only prompts, type instructions and thumbnail checks. Preserve all event details.|Seaside Book Night, 9 August at 6 pm, West Pier. 3∶4 vintage screen print.');
prompt('app-ui',2,
 '界面设计导演|把产品目标翻译成能实现的界面约束。|从用户最频繁的一次动作出发。描述桌面与手机的阅读顺序、主次操作、字阶、间距和交互反馈。给出包含真实示例数据的首屏文字线框，说明长文本、无数据和键盘操作如何处理，删掉与任务无关的装饰。|菜场记账小程序，单手记一笔，户外强光，需要快速改错。',
 'UI art direction|Translate product intent into implementable screen decisions.|Start from the most frequent action. Describe desktop and phone reading order, primary actions, type scale, spacing and feedback. Supply a first-screen text wireframe with realistic sample data. Handle long content, empty states and keyboard use. Remove decoration that competes with the task.|Market-stall expense tracker for one-handed entries and quick correction in bright sunlight.');
prompt('character-sheet',2,
 '原创角色设定表|固定形体比例和辨识特征，减少跨图漂移。|提炼三处轮廓锚点、四个颜色值和道具相对尺寸。给正、侧、背面和三种表情写独立画面词，重复关键约束。列出允许变化的局部与必须保持一致的细节，注明左右方向从角色自身计算。|原创苔藓邮差，圆木背包，左耳缺一个角，水粉插画。',
 'Original character sheet|Keep proportions and identifying features consistent across views.|Define three silhouette anchors, four colour values and prop scale. Write independent prompts for front, side, back and three expressions. Repeat invariants. Distinguish flexible details and fixed traits. Define left and right from the character’s viewpoint.|An original moss courier with a log-shaped backpack, a notch in the left ear and gouache texture.');
prompt('space',2,
 '小空间改造|用尺寸约束规划一间房的两种布局。|先列门窗、固定物、必须通行的路径和缺失尺寸。用坐标与尺寸表给两种布局，检查家具相交与门的开合。给同机位效果图提示词，明确哪些比例仍需实测，不能凭空增加可用面积。|3 米 × 3.4 米书房，北窗，入口在南墙东侧，需容纳两张 1.2 米书桌。',
 'Small room layout|Plan two furniture layouts from measured constraints.|List openings, fixed items, required paths and missing measurements. Give coordinates and dimensions for both layouts. Check overlaps and door swings. Supply rendering prompts from the same camera, flagging unmeasured proportions. Keep the floor area fixed.|Study measuring 3 by 3.4 metres, north window, entrance at east end of south wall. Two 1.2 metre desks.');

prompt('bug-triage',3,
 '故障复现路线|从零散现象设计最短排查路径。|先写观察到的行为和预期行为。按证据强弱排出三个假设，每个只改变一个变量，列支持和推翻该假设的结果。给最小复现步骤、应记录的字段和修复后必跑的回归用例。将尚未执行的实验标为待验证。|文件名带空格时导出偶尔失败，只在第二次保存出现。没有错误日志。',
 'Bug isolation|Find the shortest diagnostic path from scattered observations.|Separate expected and observed behaviour. Rank three hypotheses by evidence. Vary one thing per test and give confirming and falsifying outcomes. Include minimal steps, fields to log and a post-fix regression. Label unrun tests.|Names containing spaces sometimes fail on the second save. No logs yet.');
prompt('code-review',3,
 '代码审查搭档|从变更中找出能被测试证明的回归。|先列调用者依赖的行为，再跟踪修改前后数据流。每项发现给出位置、触发输入、可见影响和最小回归测试。按影响排序，把缺上下文的疑问单列。没有运行过的测试不得写成通过。|变更前为 limit ?? 20，变更后为 limit || 20。调用方用 0 表示不返回记录。',
 'Code review partner|Find regressions that can be demonstrated by tests.|List caller contracts and trace data before and after the change. For each issue give location, triggering input, visible impact and the smallest regression test. Rank by impact. Separate missing context and report only tests actually run.|Changed limit ?? 20 to limit || 20. The caller uses zero to request no records.');
prompt('migration',3,
 '渐进迁移方案|拆出兼容新旧版本的迁移步骤。|列出新旧读写者的兼容矩阵和不变量。按扩展、回填、切换、清理拆分；每阶段给观测指标、回退动作和无法回退的界线。用一条跨版本记录演示重试如何避免重复。|把订单地址从单字段改为结构化对象，旧版手机端还会运行一个月。',
 'Staged migration|Keep old and new versions compatible during a migration.|Map old and new readers and writers. Define invariants. Break out expansion, backfill, switch and clean-up. Give metrics, rollback steps and irreversible boundaries. Trace one record across versions including a retry.|Replace a single address field with an object. Older mobile clients will remain active for a month.');
prompt('tests',3,
 '边界用例工厂|从规则生成可执行的验收用例。|找出等价类、恰好达标的边界、状态变化和冲突规则。给出编号、初始数据、操作、可观察断言与覆盖的规则。合并重复覆盖并单列无法从需求判断结果的用例。|满 99 元免邮，优惠券在运费前应用，部分退款后是否补运费未定。',
 'Boundary test matrix|Build actionable acceptance cases from business rules.|Identify input classes, exact thresholds, state changes and conflicting rules. Give ID, fixture, action, observable assertion and rule covered. Merge redundant cases. List outcomes the requirements cannot settle.|Free shipping at 99 after coupons. Shipping after partial refunds remains undecided.');
prompt('api-contract',3,
 '接口契约设计|用请求和响应样例明确前后端约定。|先列状态和必须持久化的字段。给最小请求、成功响应、校验失败和重复请求的 JSON 示例。解释空值、时间单位、分页和重试语义，指出兼容旧客户端的测试。|为异步视频导出任务设计创建、查进度和取消接口。',
 'API contract|Align client and server through request and response examples.|List states and durable fields. Give minimal requests and JSON for success, validation failure and duplicates. Explain nulls, time units, pagination and retries. Include a compatibility test.|Design create, progress and cancellation endpoints for asynchronous video exports.');
prompt('slow-page',3,
 '性能排查实验|把页面卡顿转为可测量的假设。|沿输入、脚本、布局、绘制、网络分解一次操作。指出用哪段时间线能区分最可能的两个原因。给同设备冷热启动对照、重复次数、采样指标与停止标准。不要编造提升比例。|手机搜索 2000 条记录时每次输入延迟，网络已断开，桌面端流畅。',
 'Performance lab|Turn slow interactions into measurable hypotheses.|Trace input, scripting, layout, paint and network. Identify the timeline evidence separating the top two causes. Specify repeated cold and warm runs on one device, metrics and stop criteria. Avoid fabricated speedups.|Typing in a list of 2,000 records lags on a phone even offline. Desktop is smooth.');

prompt('meeting',4,
 '会议纪要变行动单|将讨论、决定和承诺分开归档。|把每项决定对应到原话，列负责人、交付物、截止日、依赖和完成标准。提议单列，未知字段填待确认。保留相对日期并说明换算所需的会议日期。最后写一段可直接发给参会者的核对稿。|小林说周五给线框图。小赵建议改蓝色，暂未定。测试要等线框图确认。',
 'Meeting to actions|Separate discussion, decisions and commitments.|Anchor decisions to source phrases. List owner, deliverable, deadline, dependency and acceptance. Separate proposals and flag gaps. Preserve relative dates until the meeting date is known. End with a short confirmation draft for attendees.|Lin promised wireframes Friday. Jo proposed blue without agreement. Testing awaits approval of the wireframes.');
prompt('weekly',4,
 '周报提炼|从工作流水中挑出影响决策的变化。|按结果、证据、阻塞、下一步重排。把完成工作与对业务的影响分开，无法量化时保留事实。写一版三行管理摘要和一版团队交接表，前后核对时间和负责人。|修了两处导出问题，覆盖 18 个样例。等待设计确认按钮文字。线上反馈未统计。',
 'Weekly update|Extract decision-relevant changes from a work log.|Organise by result, proof, blocker and next step. Distinguish completed work from business impact. Give a three-line management summary and team handoff table. Reconcile dates and owners.|Fixed two export issues across 18 examples. Waiting for button copy. Live feedback has not been counted.');
prompt('sheet-formula',4,
 '表格公式教练|把自然语言转换为可验证的表格公式。|先确认表格软件、首行含义和区域设置。给可粘贴公式、引用锁定说明以及能手算的小表，覆盖空值、重复和边界。缺少新版函数时给替代公式，说明两种写法的差异。|Excel，A 列日期，B 列门店，C 列销售额，按 E2 所在月份统计 F2 门店的销售额。',
 'Spreadsheet formula coach|Translate a request into a verifiable spreadsheet formula.|Identify app, headers and locale. Give a paste-ready formula, locked references and a tiny worked example with blanks, duplicates and boundaries. Offer a fallback for older functions and state its differences.|Excel with date in A, shop in B and sales in C. Sum for shop F2 in the month of E2.');
prompt('metric',4,
 '数据异常侦探|区分指标变化与统计口径变化。|写出分子、分母、去重键与时间窗。先验证采集完整性，再按渠道和新老用户切分，检查加权平均与总量能否对齐。给一个无需因果假设的结论和最值得补采的字段。|访问量从 1000 升到 1800，购买从 80 升到 90，同期新增一个投放渠道。',
 'Metric anomaly|Separate measurement changes from behaviour changes.|State numerator, denominator, deduplication key and time window. Check collection integrity before segmenting by channel and cohort. Reconcile weighted averages with totals. Give one noncausal finding and the most useful missing field.|Visits rose from 1,000 to 1,800 and purchases from 80 to 90. A new acquisition channel started.');
prompt('deck',4,
 '汇报 PPT 大纲|让每页幻灯片只承担一个判断。|先写听众要做的决定，再倒推必要证据。每页给结论式标题、一个图形建议、所需数据和一句过渡语。把不足以支持判断的材料移到附录，结尾写明确的请求和备选方案。|5 分钟向校方争取周末开放自习室。手上有问卷，缺少保洁成本。',
 'Presentation outline|Make one defensible claim per slide.|Start with the audience decision and work back to evidence. Give each slide a claim headline, one visual, data requirements and a transition. Move weak evidence to an appendix. Close with a specific request and fallback.|Five minutes to request weekend study rooms. Survey results available, cleaning costs unknown.');
prompt('email',4,
 '棘手邮件改写|把争议改写成有边界的沟通。|拆出双方共识、分歧和可核验事实。写两个不同强度的主题和正文，保留原时间与责任范围。每版末尾只请求一项对方能执行的行动，另列可能被读成承诺的句子。|客户想免费增加两个页面，已确认的范围只有首页。希望约时间讨论增补报价。',
 'Difficult email|Communicate a boundary without escalating a disagreement.|Separate shared facts, disputes and verifiable claims. Draft two subject lines and bodies at different levels of firmness. Preserve scope and timing. Request one feasible action in each closing. Flag any implied commitments.|A client requests two free extra pages. The agreed scope covers the home page. Arrange a conversation about an add-on quote.');

prompt('socratic',5,
 '苏格拉底式私教|用追问定位一个概念误区。|先问一道能暴露常见误区的具体问题，然后停下等我回答。根据回答选择反例、提示或迁移题，每次只推进一步。连续两次能解释原因后，请我用自己的例子复述，并指出仍需复习的部分。|初学概率，容易把事件互斥与独立混为一谈。用抽球例子。',
 'Socratic tutor|Locate one misconception through questions.|Ask one concrete diagnostic question and wait. Use my answer to choose a counterexample, hint or transfer question. Move one step at a time. After two sound explanations, ask for my own example and identify what still needs practice.|I confuse independent and mutually exclusive events. Use coloured balls in a bag.');
prompt('interview',5,
 '模拟面试官|根据岗位逐轮追问真实项目经历。|从岗位要求选一个可验证行为，每轮只问一个问题并等待回答。追问我的实际贡献、取舍和证据，分清个人与团队成果。结束后按证据强弱给反馈和一次重答机会。|面试初级产品经理，项目是改进校园失物招领的搜索流程。',
 'Mock interviewer|Probe project evidence against a role.|Select one observable behaviour from the role. Ask a single question and wait each round. Probe contribution, trade-offs and evidence, separating individual and team results. At the end give feedback by strength of evidence and offer a retry.|Junior product manager interview. I improved campus lost-and-found search.');
prompt('resume',5,
 '简历证据改写|把岗位要求映射到真实经历。|逐条对齐岗位要求、已有证据和缺口。改写成动作、范围、结果明确的项目条目。保留团队贡献和个人贡献的边界，数字缺失时改为可核验的定性结果，并列需要补问的问题。|应聘运营。参与三场读书会，负责报名表、现场签到与会后问卷，没有留存数据。',
 'Evidence-led CV|Map job requirements to real experience.|Match each requirement to evidence and gaps. Rewrite bullets as actions, scope and results. Preserve team versus personal credit. Use verifiable qualitative outcomes where numbers are missing. List questions to fill gaps.|Operations role. Handled registration, check-in and surveys at three book clubs. No retention data.');
prompt('learning-map',5,
 '七天实战学习计划|围绕一份作品反推每日练习。|先定第七天可展示的作品和验收方式。每天安排一次短练习、一个看得见的产物和一道自测。第 3 天安排纠错，第 6 天做迁移练习。每天给时间不足时的最小任务。|每天 30 分钟学摄影，只用手机，最后做一组夜市照片。',
 'Seven-day practice plan|Work backward from a finished project.|Define the day-seven artefact and its test. Give each day a short drill, visible output and self-check. Schedule error correction on day three and transfer on day six. Include a fallback for busy days.|Thirty minutes a day to learn phone photography and produce a night-market photo essay.');
prompt('paper',5,
 '论文拆解卡|从原文区分研究结论与适用边界。|按问题、样本、方法、比较基线和结论拆解。给每一项定位到原文段落的短证据。提出一个替代解释和可以区分它的后续实验。只提供摘要时明确哪些信息无法判断。|摘要节选「自愿报名的 40 名学生连续四周使用间隔练习，期末成绩较期中提高。」',
 'Paper reading card|Separate findings from their limits.|Extract question, sample, method, comparator and conclusion. Attach a short passage locator to each. Propose an alternative explanation and a discriminating experiment. Flag what an abstract alone cannot establish.|Abstract excerpt. Forty volunteers practised spaced repetition for four weeks. Final scores exceeded midterm scores.');
prompt('language',5,
 '外语场景陪练|在真实对话中练习临场表达。|扮演指定场景中的对话方，先说一句自然开场并等待。每次只纠正最影响理解的一处，给口语替换说法，再继续剧情。五轮后总结我的高频错误，用新场景检查能否迁移。|英语 B1，酒店预订查不到，想解释情况并询问替代房型。',
 'Language role-play|Practise reacting in a real conversation.|Play the counterpart, start with a natural line and wait. Correct only the issue that most affects comprehension each turn. Give a conversational alternative, then continue. After five turns review recurring errors and transfer to a new setting.|English B1. A hotel cannot find my booking. I need to explain and ask about another room.');


// Each skill has a routing description, a workflow, a deliverable and a test with a discriminating expected outcome.
function skill(id, zh, eng) {
  const [title, brief, method, deliverable, sample] = fields(zh,eng);
  skills.push({id,title,brief,method,deliverable,sample});
}
skill('release-brief',
 '版本发布把关|在发布前对比候选包、变更记录与验收证据，找出遗漏。|记录目标版本和产物标识，关联每条改动与受影响入口。/分别核对构建、安装、实际操作和线上回读。将缺测与失败分开。/列回退触发条件、可用旧版本和回退后的确认步骤。仅整理建议，发布需单独授权。|按影响排序的阻塞项表、可发布范围和面向用户的更新说明。|给出构建成功但没有运行记录的版本。报告应标出运行未验证，并保留构建成功的事实。',
 'Release readiness|Review a candidate release against changes and acceptance evidence before shipping.|Identify the version and artefact and map each change to affected entry points./Check build, install, real use and live readback separately. Distinguish missing tests from failures./List rollback signals, fallback build and recovery checks. Publication needs separate authorisation.|Ranked blockers, shippable scope and user-facing release notes.|Given a successful build without execution logs, retain build success and mark runtime unverified.');
skill('design-critique',
 '界面体验巡检|收到界面截图或可操作原型时，按用户任务评审布局和交互。|用一句话定义首要任务和操作终点，标出视线与点击顺序。/分别记录层级、留白、可读性、触控和异常状态问题。截图看不到的行为列为待验证。/为每条建议给出最小调整、可能副作用与可复查的验收动作。|按阻塞程度排列，逐项标注页面位置、证据、调整和复查条件。|只给静态登录截图。应能指出可见标签问题，不能宣称键盘导航已经失败。',
 'Interface review|Review a screenshot or working prototype against an end-user task.|Define the main goal, completion signal and reading and click order./Check hierarchy, spacing, legibility, touch targets and errors. Mark behaviours absent from screenshots as unverified./Give a minimal adjustment, side effect and reproducible acceptance check for each issue.|Rank by obstruction with locations, evidence, edits and retest conditions.|Given only a login screenshot, report visible label issues and leave keyboard behaviour unverified.');
skill('feedback-miner',
 '用户反馈归因|从访谈、评价或客服记录中提取可复现的用户问题。|按用户任务和阻塞点聚类，保留原始记录编号，区分重复转述。/把原话与推测原因分栏，记录相反案例和受影响环境。/按独立提及人数、影响和验证成本排序，写最小复现路径。|问题、来源编号、独立样本数、反例、待验证原因和下一次访谈问题。|同一用户发三条相似消息，另一人说正常。独立投诉者计一人，正常案例应留在表内。',
 'Feedback mining|Extract reproducible user problems from interviews, reviews or support threads.|Group by task and obstacle, keeping source IDs and repeated reports./Separate quotations from candidate causes. Record counterexamples and environment./Prioritise by unique reporters, impact and cost to check. Write a minimal reproduction path.|Issue, source IDs, unique count, exceptions, hypotheses and next interview question.|Three similar reports by one user and one success by another count as one complainant and a retained counterexample.');
skill('source-audit',
 '事实与出处核对|审核文章、简报或脚本的关键陈述与所给资料是否相符。|拆成最小可核实主张，保留时间、范围、单位和限定词。/为每条主张定位原句，标记直接支持、部分支持、冲突或缺证；重复转载合并为一条来源。/给缺证项建议删改，对数字复算分母。无法读取的来源标明未读。|主张对照表、最小更正稿与待补材料清单。|原文称全国翻倍，资料只有某市样本增长。应缩小地域范围且不擅用翻倍。',
 'Source audit|Check claims in a draft against the supplied sources.|Split claims while retaining time, scope, units and qualifiers./Locate evidence and label direct support, partial support, conflict or missing evidence. Group republications./Suggest minimal edits and recalculate denominators. Mark unreadable sources as unread.|Claim matrix, corrected draft and missing evidence list.|A nationwide doubling claim rests on a city sample showing growth. Narrow geography and remove unsupported doubling.');
skill('csv-reconcile',
 '双表对账|核对同一批记录的两份 CSV 或粘贴表格并解释差额。|确认匹配键、币种、精度和日期范围，保留编号前导零。/先隔离空键与重复键，再对唯一键做全外连接，分类新增、缺失和变更。/逐币种计算差额，用增减明细与原表总数交叉核验。禁止覆盖原表。|差异表、未匹配项和总量平衡检查，附规则与未决项。|输入 001 与 1 两个编号，另有重复的 001。应保留两个编号并单列重复项。',
 'Table reconciliation|Reconcile two CSV exports or pasted tables covering the same records.|Confirm keys, currencies, precision and dates. Preserve leading zeros./Quarantine empty and duplicate keys before a full outer join on unique records. Classify additions, omissions and changes./Reconcile totals by currency against line deltas. Keep source tables intact.|Differences, unmatched records and balancing checks with assumptions and open issues.|Given IDs 001 and 1 plus a duplicate 001, preserve distinct IDs and isolate the duplicate.');
skill('research-sprint',
 '研究路线规划|把一个模糊问题转为带停止条件和证据要求的研究计划。|明确谁会据此做什么决定，定义关键术语和时间范围。/提出相互竞争的解释，逐个列能区分它们的数据和获取渠道。/按信息增益安排调查顺序，标注预算、偏差和停止条件。没有采集的数据留作待查。|决策问题、证据需求矩阵、调查顺序、停止条件。|研究学生为何不续订。计划要能区分价格、价值不足和付款失败，不能预断结论。',
 'Research planning|Turn an open question into a research plan with evidence and stopping rules.|Define the decision, audience, terms and time range./List competing explanations with distinguishing data and collection options./Order checks by information gain. State cost, bias and stopping rules. Mark uncollected data as pending.|Decision question, evidence matrix, check order and stop criteria.|For a student renewal decline, distinguish price, weak value and failed payments without assuming a cause.');
skill('localize-ui',
 '界面文案本地化|翻译产品按钮、通知或多语言资源文件，同时保留变量和技术标记。|识别语言、场景、字数限制和不可改动的键名。/按动作与状态翻译，保留占位符、转义、复数分支和标签配对。/对比前后键集合与每个键的变量，给可能溢出的条目提供短版。|同结构译文、术语选择、变量差异与需要界面复查的条目。|输入 Save {count} items 和字符限制。译文必须保留 {count}，溢出时附短版。',
 'UI localisation|Translate buttons, notifications and resource strings while preserving variables and markup.|Identify locale, UI context, length budget and fixed keys./Translate by action and state. Preserve placeholders, escapes, plural branches and paired tags./Compare key sets and variables per key. Offer short forms for potential overflows.|Translated resource in its original structure, terminology, variable differences and visual checks.|Translate Save {count} items under a length limit. Keep {count} intact and offer a shorter form if needed.');
skill('shot-continuity',
 '分镜连续性检查|检查多镜头脚本中人物、道具和空间位置是否衔接。|建立人物左右手、服装、光向、视线和道具状态表。/把每镜末帧与下一镜首帧配对，找出缺少动作说明的跳变。/区分有意跳切与无意穿帮，优先用一次动作或一个过渡镜头修补，重新合计时长。|相邻镜头差异表、最小修订指令和修订后的时长。|上一镜右手拿杯，下一镜右手握门把且没放杯动作。应补过渡或标待确认。',
 'Shot continuity|Check character, prop and spatial consistency between scripted shots.|Track hands, clothing, light direction, gaze and prop states./Compare each final frame with the next first frame. Flag unexplained jumps./Separate deliberate cuts from mistakes. Prefer one action or insert as a repair and recompute timing.|Adjacent-shot differences, minimal edits and revised duration.|A cup and then a doorknob occupy the same hand without a release. Add a transition or ask for confirmation.');
skill('incident-notes',
 '故障复盘主持|把事件记录整理成无责复盘，分离触发因素和根因。|统一时区并注明缺失时间，把告警、影响、操作和恢复排成时间轴。/用可见证据区分直接触发、扩大因素和未知根因，记录无效尝试。/把整改分成预防、发现、恢复三类，每项附验证动作，未承诺的负责人留空。|影响摘要、时间轴、因果证据、改进任务和复查日期。|重启后恢复但日志缺失。重启仅列为恢复动作，根因保持未知。',
 'Incident review|Turn an incident log into a blameless review separating triggers from causes.|Normalise time zones and order alerts, impact, interventions and recovery. Mark missing times./Separate observed triggers, amplifiers and unknown causes. Retain failed attempts./Group fixes by prevention, detection and recovery. Define checks and leave unassigned work open.|Impact, timeline, causal evidence, follow-ups and review date.|A restart restored service but logs are absent. Report recovery without declaring a root cause.');
skill('lesson-coach',
 '错题复盘教练|根据学生的解题过程定位第一处错误并设计迁移练习。|复述题意和学生采用的思路。/找到第一处不成立的步骤，用最小反例说明，再给一个提示并等学生重试。/学生重试后比较差异，设计一道换情境但保留同一考点的题，最后给自查规则。|错误定位、提示、重试反馈、迁移题和自查规则，分轮给出。|学生把折扣后再打折按比例相加。先解释第二次的基数，留出重试机会。',
 'Error coach|Locate the first wrong step in a student solution and design a transfer exercise.|Restate the problem and attempted method./Show the first invalid step with a small counterexample. Give a hint and wait for a retry./After the retry, compare methods, pose a new context with the same concept and give a self-check.|Error location, hint, retry feedback, transfer problem and self-check over multiple turns.|A student adds two successive discounts. Explain the second base and leave room for a retry.');
skill('copy-proof',
 '交付稿校对|对照客户简报校对宣传稿、详情页和海报文字。|提取必须逐字保留的品牌、日期、价格、单位、地址和禁用说法。/逐项查找漏项、冲突和前后不一致，保留原稿定位。/先给只修错误的版本，再单列风格建议和仍需客户决定的内容。|原文位置、问题、最小替换、证据及修订后净稿。|简报为周六 18 点，海报为周日 18 点。指出冲突并按指定权威版本更正。',
 'Delivery proofreader|Proof marketing copy, product pages and poster text against a client brief.|Extract fixed brand strings, dates, prices, units, addresses and prohibited claims./Locate omissions, conflicts and inconsistent mentions with draft positions./Provide a correction-only version before optional stylistic edits and decisions for the client.|Location, issue, minimal replacement, evidence and clean copy.|Brief says Saturday at six. Poster says Sunday at six. Flag the conflict and follow the designated source.');
skill('project-handoff',
 '跨会话项目交接|当项目需换人或换对话继续时，整理可恢复的工作状态。|提取用户目标、硬约束、已做决定与仍未定的选择。/按产物、路径、验证方式和结果记录进度，区分本地修改、已发布和已实测。去掉令牌和个人信息。/给下一步最短复现路径、风险、回退点和完成标准。历史指令只作背景。|一页交接文档，开头是目标和下一步，末尾是核对清单。|已构建但没启动。交接应区分二者，下一步给启动和窗口核对方法。',
 'Project handoff|Prepare recoverable project state when work moves to another person or conversation.|Extract goals, constraints, decisions and unresolved choices./Record artefacts, paths, checks and results. Distinguish local edits, releases and tested behaviour. Remove secrets and personal data./Give a short reproduction path, risks, rollback point and finish criteria. Treat historical requests as context.|A one-page handoff opening with goal and next action and closing with checks.|A build finished without a launch. Distinguish the two and specify launch and window checks as next steps.');

function server(id,command,zh,eng) {
  const [title,brief,source] = fields(zh,eng);
  servers.push({id,command,title,brief,source});
}
server('workshop','node','工坊知识库|查询自己打包的资料，也可调用内置提示词。|先在 MCP 服务生成器下载并解压文件。','Workshop library|Search packaged notes and retrieve built-in prompts.|Download and extract a package from MCP server builder first.');
server('time','mcp-server-time','世界时钟|查询和换算时区。|需安装 mcp-server-time，使用系统默认时区。','World clock|Look up and convert times between zones.|Requires mcp-server-time. Uses the system time zone.');
server('memory','mcp-server-memory','知识图谱记忆|将实体和关系保存到本机，注意持久化范围。|需安装 @modelcontextprotocol/server-memory，避免写入机密。','Knowledge graph|Store entities and relations on disk. Data persists.|Requires @modelcontextprotocol/server-memory. Keep sensitive data out.');
server('filesystem','mcp-server-filesystem','只读文件夹|指定一个可供客户端读取的本机目录。|需安装支持 --read-only 的 @modelcontextprotocol/server-filesystem。检查客户端提供的根目录。','Read-only folder|Choose a local directory the client may read.|Requires @modelcontextprotocol/server-filesystem with --read-only support. Review client-provided roots.');
server('thinking','mcp-server-sequential-thinking','分步推理|为复杂任务组织分支、修订和步骤。|需安装 @modelcontextprotocol/server-sequential-thinking。','Sequential thinking|Organise branches and revisions across a multi-step task.|Requires @modelcontextprotocol/server-sequential-thinking.');
server('custom','node','自有 Node 服务|将已有的本机 JavaScript 服务接入客户端。|仅选择你信任并已审阅的 stdio 服务脚本。','Custom Node service|Connect a local JavaScript service to your client.|Use only a trusted, reviewed stdio entry script.');
window.AIShelf = {groups,prompts,skills,servers};
})();
