// English / 简体中文 for the trip pages.
// The page is written in English; when Chinese is picked, this swaps the words on screen
// (and in pop-ups) using the phrase list below. Names, amounts and flight numbers stay as they are.
(function () {
  "use strict";
  const KEY = "trip.lang";
  let lang = localStorage.getItem(KEY);
  if (lang !== "en" && lang !== "zh") lang = /^zh/i.test(navigator.language || "") ? "zh" : "en";
  window.TRIP_LANG = lang;

  // Whole phrases (exact match after trimming).
  const WORDS = {
    "Projects": "项目", "Books": "读书", "Trips": "旅行", "About": "关于", "Contact": "联系",
    "All trips": "全部旅行", "Snowboard trip 2027": "2027 滑雪之旅", "Snowboard trip": "滑雪之旅",
    "I am": "我是", "Pick your name": "选择你的名字", "dinner only": "只吃晚饭", "(dinner)": "(晚饭)",
    "Tap your photo": "点你的头像", "Change": "更换",
    "Demo mode: bills are saved only in this browser, and receipt reading is off until the backend is connected.": "演示模式：账单只保存在这个浏览器里，后台连上之前不能读取收据。",
    "Enter the trip code": "输入旅行密码",
    "James shared a code in the group chat. You only need to enter it once on this phone.": "James 在群里发了密码。这台手机只需要输入一次。",
    "Open": "打开", "Trip code": "旅行密码",
    "Flights": "航班", "Cars": "车辆安排", "Airbnb": "民宿", "Bills": "账单", "Who owes whom": "谁欠谁", "Owes": "谁欠谁", "Me": "我",
    "Who flies when, so we can plan airport pickups. Before take-off you see the departure time; once a flight has left, it switches to the landing time. Times are local (Chicago is 1 hour ahead of Salt Lake City).": "大家几点飞，方便安排接机。起飞前显示起飞时间，起飞后改为落地时间。时间都是当地时间（芝加哥比盐湖城早 1 小时）。",
    "Upload your flight screenshot": "上传航班截图", "Add a flight by hand": "手动添加航班",
    "The screenshot is only read, never saved, and names on it are never shown.": "截图只用来读取，不会保存，上面的姓名也不会显示。",
    "Who is where": "谁在哪儿", "Flight details": "航班详情", "Going": "去程", "Coming home": "回程",
    "Depart": "起飞", "Arrive": "到达", "Non-stop": "直飞", "TBD": "待定", "time TBD": "时间待定",
    "Grouped by flight times. Each car's rental, gas and parking are split only between the people in that car. Tap a car to see pick-up times, seats and costs, and to upload receipts.": "按航班时间分车。每辆车的租车费、油费和停车费只由这辆车的人平摊。点车辆查看取车时间、座位和费用，也可以上传收据。",
    "Pick up": "取车", "Drop off": "还车", "free": "空位", "Car costs so far": "目前车费",
    "Split only between the people in this car, and added to": "只由这辆车的人平摊，并计入", "who owes whom": "谁欠谁",
    "Upload rental or gas receipt": "上传租车或加油收据", "Add by hand": "手动添加",
    "Pick-up tomorrow": "明天取车", "On the road": "用车中", "Returned": "已还车", "Details to come": "详情待定",
    "Switch to": "换到", "or drag your photo onto another car": "或把你的头像拖到另一辆车",
    "Upload a receipt photo": "上传收据照片", "Add a bill by hand": "手动添加账单", "Record a payment": "记录还款",
    "Trip total": "旅行总花费", "Average per person": "人均", "No bills yet. Upload a receipt photo to add the first one.": "还没有账单。上传收据照片来添加第一笔。",
    "The fewest payments that settle every bill. Once you pay someone, tap “Mark paid” so it counts.": "用最少的转账结清所有账单。付钱给别人后，点“标记已付”。",
    "Nobody owes anything right now.": "现在谁也不欠谁。", "Per person": "每个人", "Person": "人", "Paid": "已付",
    "Who lands when, so we can plan airport pickups. Tap a flight for details. Local times (Chicago is 1 hour ahead).": "谁几点落地，方便安排接机。点航班看详情。均为当地时间（芝加哥比盐湖城早 1 小时）。",
    "Leave room for ski bags": "给雪具包留空间", "Hide": "隐藏",
    "We count 1 ski or snowboard bag per person": "按每人 1 个滑雪板或单板包计算",
    "A 5-seat SUV fits about 3 people with 3 ski bags": "一辆 5 座 SUV 大约只能装 3 个人和 3 个雪具包",
    "4 or 5 people with ski bags: book 2 cars or a minivan": "4–5 个人带雪具包：订 2 辆车或一辆小型面包车",
    "Change your bags inside your car if yours are different": "如果你的行李不一样，在你的车里修改",
    "Everything fits": "全部装得下", "Tight fit": "刚好装下", "Doesn't fit": "装不下", "Bags don't fit": "行李装不下",
    "No room for more people or bags": "没有空间再加人或行李", "Car type": "车型", "Your bags": "你的行李",
    "Ski or snowboard bags": "滑雪板 / 单板包", "Big suitcases": "大行李箱", "One fewer": "减一个", "One more": "加一个",
    "Returning the car": "还车", "Return time": "还车时间", "Drive time (min)": "车程（分钟）", "Save": "保存", "Use map estimate": "用地图估算", "Add the pick-up time to see when you'll arrive": "填上取车时间就能看到几点到", "Map estimate for normal traffic. Leave earlier if it snows": "地图估算（正常路况），下雪请提早出发",
    "Add the return time below to see when to leave": "在下面填还车时间，就能看到几点出发",
    "Couldn't find the drive time. Type it in below.": "找不到车程，请在下面手动填写。",
    "Where we stay": "住的地方", "Address": "地址", "Street, city, state": "街道、城市、州", "Map": "地图", "Change": "修改",
    "Or upload a booking screenshot": "或上传订单截图", "Used to work out the drive from each car's pick-up spot and to its return spot": "用来计算从取车点过来和去还车点的车程",
    "Anyone on the trip can add or change it": "旅行里任何人都可以添加或修改",
    "Finding the drive time…": "正在计算车程…", "Reading the photo…": "正在读取照片…",
    "Couldn't find an address in that photo. Type it in instead.": "照片里找不到地址，请手动输入。",
    "Sort by": "排序", "Departure time": "起飞时间", "Arrival time": "到达时间",
    "Split only between the people in this car": "只由这辆车的人平摊", "Added to": "计入",
    "Sedan": "轿车", "Compact": "小型车", "SUV": "SUV", "Large SUV": "大型 SUV", "Minivan": "小型面包车", "Pickup": "皮卡", "Van": "大面包车", "Coupe": "双门跑车", "Convertible": "敞篷车", "Wagon": "旅行车", "Electric": "电动车",
    "Not decided yet": "还没定", "Flying in": "去程航班", "Flying home": "回程航班", "Your bed": "你的床位", "Your car": "你的车", "Your share": "你的分摊", "You paid": "你已付", "You get back": "你应收回", "You owe": "你欠", "Balance": "余额",
    "Ready for the trip": "出发准备", "Bed": "床位", "Flight": "航班", "Car": "车", "Paid up": "已结清", "Packing list": "行李清单",
    "ID and boarding pass": "证件和登机牌", "Snowboard or rental booking": "雪板或租板预订", "Boots": "雪鞋", "Helmet": "头盔", "Goggles": "雪镜", "Gloves": "手套", "Base layers": "速干内衣", "Snow jacket and pants": "滑雪服和滑雪裤", "Neck warmer": "围脖", "Wool socks": "羊毛袜", "Sunscreen and lip balm": "防晒霜和润唇膏", "Phone charger": "手机充电器", "Swimsuit (hot tub)": "泳衣（泡热水池）", "Cash or card for tips": "小费用现金或卡",
    "Check in": "入住", "Check out": "退房", "Tomorrow!": "明天出发！", "Trip done": "旅行结束",
    "Share of bills": "应分摊", "To settle up": "待结清", "gets back": "应收回", "owes": "欠", "Paid by": "付款人", "Receipt": "收据", "Payment": "转账", "· Share": "· 应摊", "See all ›": "查看全部 ›", "Show less ›": "收起 ›", "Paid back / got back": "已还 / 已收", "Balance": "余额", "even": "已结清",
    "Mark paid": "标记已付", "Delete": "删除", "pays": "付给",
    "Confirm this bill": "确认账单", "Is this right?": "这样对吗？", "Add a bill": "添加账单", "What was it": "这是什么",
    "Total amount": "总金额", "Date": "日期", "Category": "类别", "Who paid": "谁付的", "Who is included (split evenly)": "谁参与（平摊）",
    "Lodging (Airbnb)": "住宿（民宿）", "Rental car": "租车", "Car rental": "租车", "Gas": "油费", "Dinner": "晚饭", "Lunch": "午饭",
    "Groceries": "超市采购", "Lift tickets": "缆车票", "Gear rental": "装备租赁", "Parking": "停车", "Others": "其他", "Other": "其他",
    "Dinner & food": "吃饭", "Everyone": "所有人", "Everyone + dinner guests": "所有人 + 晚饭朋友", "Clear": "清空",
    "Cancel": "取消", "Add to bills": "加入账单", "Pick at least one person.": "至少选一个人。",
    "Use this when someone pays a friend back (Venmo, Zelle, cash).": "有人还钱给朋友时用这个（Venmo、Zelle、现金）。",
    "From": "从", "To": "到", "Amount": "金额", "Save payment": "保存还款",
    "Is this your flight?": "这是你的航班吗？", "Flight number": "航班号", "Departs": "起飞时间", "Arrives": "到达时间",
    "Change planes in (if any)": "转机城市（如有）", "Coming home (leave empty if not booked)": "回程（没订就留空）",
    "Who is on this flight": "谁坐这班飞机", "Save flight": "保存航班",
    "Bills are split evenly between the people on each bill. Amounts are in": "每笔账单由参与的人平摊。金额单位：",
    "Receipt photo": "收据照片", "e.g. Airbnb, Hertz car rental": "例如：民宿、Hertz 租车", "e.g. 3970": "例如 3970",
    "Still missing from you": "你还缺这些", "Upload rental receipt": "上传租车收据", "Upload flight screenshot": "上传航班截图",
    "Your flight isn't on the page yet.": "你的航班还没有添加。",
    "Your bed": "你的床", "Your flight": "你的航班", "Your car": "你的车", "Your share so far": "你目前应付", "You paid": "你已付",
    "You're all square.": "你已经结清了。", "Paid for something?": "付了什么钱？",
    "Upload item (receipt photo)": "上传账单（收据照片）", "Add item by hand": "手动添加账单",
    "Not staying at the Airbnb": "不住民宿", "Not in our cars": "不坐我们的车", "Not sent yet": "还没提供", "To be decided": "待定",
    "Flights not sent yet": "还没提供航班", "Upload a screenshot of your flight with the button above.": "用上面的按钮上传你的航班截图。",
    "Return flight": "回程航班", "Driver": "司机", "Bedrooms": "卧室", "Yours": "你的",
    "Tap a car to see pick-up times, seats and costs, and to upload receipts.": "点车辆查看取车时间、座位和费用，也可以上传收据。", "Flights home": "回程航班", "See all": "查看全部", "Show less": "收起",
    "Who flies when, so we can plan airport pickups. Tap a flight for details. Times are local (Chicago is 1 hour ahead of Salt Lake City).": "大家几点飞，方便安排接机。点航班看详情。时间都是当地时间（芝加哥比盐湖城早 1 小时）。",
    "Chicago": "芝加哥", "Salt Lake": "盐湖城", "Los Angeles": "洛杉矶", "San Francisco": "旧金山", "Seattle": "西雅图", "Las Vegas": "拉斯维加斯", "New York": "纽约", "Boston": "波士顿", "Dallas": "达拉斯", "Houston": "休斯顿", "Atlanta": "亚特兰大", "Phoenix": "凤凰城", "Newark": "纽瓦克", "Minneapolis": "明尼阿波利斯",
    "Chicago Midway": "芝加哥中途", "Chicago O'Hare": "芝加哥奥黑尔", "Denver": "丹佛", "Remove uploaded flight": "删除上传的航班", "Couple": "情侣", "Main": "主菜单", "Trip sections": "页面分区",
    "Reading your receipt…": "正在读取收据…", "Reading your flight…": "正在读取航班…",
    "Type the total from the photo.": "请按照片输入总金额。", "Tick who is on this flight.": "勾选坐这班飞机的人。",
    "Add at least the flight number or date.": "至少填写航班号或日期。", "Pick two different people.": "请选两个不同的人。",
    "Enter the amount.": "请输入金额。", "Enter the total amount.": "请输入总金额。", "Pick at least one person to split with.": "至少选一个人来平摊。",
    "The AI couldn't read this receipt clearly. Please type the amount.": "AI 没看清这张收据，请手动输入金额。",
    "The AI read this from your photo. Check the total and who shares it, then tap Add.": "AI 从照片里读到了这些。请核对金额和参与的人，然后点添加。",
    "Receipt reading is off in demo mode. Type the total from the photo.": "演示模式下不能读收据，请按照片输入总金额。",
    "The AI couldn't read this screenshot clearly. Please type the details.": "AI 没看清这张截图，请手动填写。",
    "The AI read this from your screenshot. Check it and tick everyone on this booking, then tap Save.": "AI 从截图里读到了这些。请核对，并勾选这张订单上的所有人，然后点保存。",
    "Reading screenshots is off in demo mode. Type the flight details.": "演示模式下不能读截图，请手动填写航班。",
    "That file isn't a photo this browser can open (try a JPG or PNG screenshot).": "这个浏览器打不开这个文件（请用 JPG 或 PNG 截图）。",
    "Remove this uploaded flight?": "删除这条上传的航班？",
    "That code didn't work. Check the group chat and try again.": "密码不对。请看看群里的消息再试一次。"
  };

  // Phrases with changing parts. Applied in order to any text left after the exact match.
  const T = (re, fn) => [re, fn];
  const time = (h, m, ap) => (ap.toUpperCase() === "AM" ? "上午" : "下午") + h + ":" + m;
  const WD = { Sun: "周日", Mon: "周一", Tue: "周二", Wed: "周三", Thu: "周四", Fri: "周五", Sat: "周六" };
  const MO = { Jan: 1, Feb: 2, Mar: 3, Apr: 4, May: 5, Jun: 6, Jul: 7, Aug: 8, Sep: 9, Oct: 10, Nov: 11, Dec: 12 };
  const PATTERNS = [
    T(/^(.*?)\s*Airbnb rooms$/, (_, n) => (n ? n.replace("Salt Lake City", "盐湖城") + " " : "") + "民宿房间"),
    T(/^Flights to (\w+)$/, (_, a) => "飞往 " + a + " 的航班"),
    T(/^(\d+) flights?$/, (_, n) => n + " 个航班"),
    T(/^Coming home: (.+)$/, (_, x) => "回程：" + x),
    T(/^Going: (.+)$/, (_, x) => "去程：" + x),
    T(/^Remove uploaded flight \((.+)\)$/, (_, n) => "删除上传的航班（" + n + "）"),
    T(/^(\d+) cars?$/, (_, n) => n + " 辆车"), T(/^(\d+) rooms?$/, (_, n) => n + " 间房"),
    T(/^Hi (.+)$/, (_, n) => "你好，" + n),
    T(/^Pick-up in (\d+) days$/, (_, n) => n + " 天后取车"),
    T(/^(\d+) of (\d+) taken$/, (_, a, b) => "已坐 " + a + "/" + b),
    T(/^Same flight home as (.+)$/, (_, n) => "回程同机：" + n),
    T(/^Takes off from (\w+)$/, (_, a) => "从 " + a + " 起飞"),
    T(/^Lands (\w+) at (.+)$/, (_, a, t) => t + " 到达 " + a),
    T(/^Lands in (\w+)$/, (_, a) => "到达 " + a),
    T(/^Lands (\w+)$/, (_, a) => "到达 " + a),
    T(/^Leaves (\w+)$/, (_, a) => "从 " + a + " 出发"),
    T(/^Flying to (\w+)$/, (_, a) => "飞往 " + a),
    T(/^Flying home from (\w+)$/, (_, a) => "从 " + a + " 回家"),
    T(/^No flight yet: (.+)$/, (_, n) => "还没有航班：" + n),
    T(/^No rental receipt for (.+?) yet\. If you booked it, upload it\.$/, (_, c) => c + " 还没有租车收据。如果是你订的，请上传。"),
    T(/^Rental details for (.+?) \(pick-up place and time\) aren't in yet\. If you booked it, send the booking to James\.$/, (_, c) => c + " 的取车地点和时间还没有。如果是你订的，请把订单发给 James。"),
    T(/^The Airbnb cost is split evenly between all (\d+) of us \((.+?) total, about (.+?) each\)\.$/, (_, n, t, e) => "民宿费用由我们 " + n + " 个人平摊（总共 " + t + "，每人约 " + e + "）。"),
    T(/^(\d+) bills?$/, (_, n) => n + " 笔账单"),
    T(/^(\d+) seats$/, (_, n) => n + " 座"),
    T(/^automatic$/, () => "自动挡"),
    T(/^booked by (.+)$/, (_, n) => "由 " + n + " 预订"),
    T(/^(.+) or similar$/, (_, m) => m + " 或同级车型"),
    T(/^(.+) \(guessed\)$/, (_, t) => (WORDS[t] || t) + "（猜的）"),
    T(/^(\d+) (people|person) · (\d+) ski or snowboard bags?(?: · (\d+) suitcases?)?$/, (_, p, __, s2, c) => p + " 人 · " + s2 + " 个雪具包" + (c ? " · " + c + " 个大行李箱" : "")),
    T(/^Fold down (\d+) back seats? for the long bags$/, (_, n) => "放倒 " + n + " 个后排座位放雪具包"),
    T(/^Room left: (\d+) seats?, (\d+) bags?$/, (_, a, b) => "还剩 " + a + " 个座位、" + b + " 个行李位"),
    T(/^More people than seats \((\d+)\)$/, (_, n) => "人数超过座位数（" + n + "）"),
    T(/^This (.+) takes about (\d+) people with a ski bag each$/, (_, t, n) => "这辆" + (WORDS[t] || t) + "大约只能坐 " + n + " 个人、每人一个雪具包"),
    T(/^Book (\d+) cars like this$/, (_, n) => "要订 " + n + " 辆这样的车"),
    T(/^Or one bigger car: (.+)$/, (_, l) => "或换一辆更大的车：" + l.split(", ").map((x) => WORDS[x] || x).join("、")),
    T(/^Drive to where we stay: about (.+?) \(normal traffic\)$/, (_, d) => "开车到住处：约 " + d.replace(" h", " 小时").replace(" min", " 分钟") + "（正常路况）"),
    T(/^Arrive around (\d+:\d\d) (AM|PM)( the next day)?$/, (_, t, ap, n) => "约" + (n ? "次日" : "") + (ap === "AM" ? "上午" : "下午") + t + "到"),
    T(/^Includes (\d+) min to get the car$/, (_, n) => "已留 " + n + " 分钟取车"),
    T(/^Check-in is (\d+:\d\d) (AM|PM)$/, (_, t, ap) => "入住时间是" + (ap === "AM" ? "上午" : "下午") + t),
    T(/^Drive from where we stay: about (.+?)( \(typed in\))?$/, (_, d, m) => "从住处开车：约 " + d.replace(" h", " 小时").replace(" min", " 分钟") + (m ? "（手动填写）" : "")),
    T(/^Leave by (.+?)( the night before)?$/, (_, t, n) => (n ? "前一晚 " : "") + t + " 前出发"),
    T(/^Includes (\d+) min for gas and the return$/, (_, n) => "已留 " + n + " 分钟加油和还车"),
    T(/^Add the address of where we stay \($/, () => "添加住处地址（"),
    T(/^\) to see the drive time$/, () => "）就能看到车程"),
    T(/^Pick up: (.+)$/, (_, x) => "取车：" + x),
    T(/^Return: (.+)$/, (_, x) => "还车：" + x),
    T(/^Found: (.+)\. Finding the drive time…$/, (_, a) => "找到：" + a + "。正在计算车程…"),
    T(/^Couldn't read that photo: ([\s\S]*)$/, (_, m) => "读取照片失败：" + m),
    T(/^Couldn't save: ([\s\S]*)$/, (_, m) => "保存失败：" + m),
    T(/^Type the drive time in minutes, from 0 to 600\.$/, () => "请输入车程分钟数，0 到 600。"),
    T(/^Split evenly between all (\d+) of us$/, (_, n) => "由我们 " + n + " 个人平摊"),
    T(/^(\$[\d,.]+) total$/, (_, a) => "总共 " + a),
    T(/^About (\$[\d,.]+) each$/, (_, a) => "每人约 " + a),
    T(/^(\d+) more$/, (_, n) => "还有 " + n + " 人"),
    T(/^(\d+) days to go$/, (_, n) => "还有 " + n + " 天"),
    T(/^Day (\d+) of (\d+)$/, (_, a, b) => "第 " + a + " 天 / 共 " + b + " 天"),
    T(/^(\d+) nights$/, (_, n) => n + " 晚"),
    T(/^(\d+) bedrooms$/, (_, n) => n + " 间卧室"),
    T(/^(.+) \(me\)$/, (_, n) => n + "（我）"),
    T(/^Couldn't save the driver: ([\s\S]*)$/, (_, m) => "保存司机失败：" + m),
    T(/ · you drive$/, () => " · 你开车"),
    T(/ · (\S+) drives$/, (_, n) => " · " + n + " 开车"),
    T(/^With (.+)$/, (_, n) => "同行：" + n),
    T(/^[✓○] (Bed|Flight|Car|Paid up)$/, (m, w) => m[0] + " " + ({ Bed: "床位", Flight: "航班", Car: "车", "Paid up": "已结清" })[w]),
    T(/^(\d+) bills? · (\d+) payments?$/, (_, a, b) => a + " 笔账单 · " + b + " 笔转账"),
    T(/^(\d+) payments?$/, (_, n) => n + " 笔转账"),
    T(/^You pay (.+)$/, (_, a) => "你付给 " + a),
    T(/^(.+?) pays you$/, (_, a) => a + " 付给你"),
    T(/^(.+?) pays (.+)$/, (_, a, b) => a + " 付给 " + b),
    T(/^(.+?) paid (.+)$/, (_, a, b) => a + " 已付给 " + b),
    T(/^Payment · (.+)$/, (_, d) => "转账 · " + d),
    T(/^Paid for bills: (.+?) · Share of bills: (.+)$/, (_, a, b) => "已付账单：" + a + " · 应分摊：" + b),
    T(/^Paid back: (.+?) · Got back: (.+)$/, (_, a, b) => "已还：" + a + " · 已收：" + b),
    T(/ · Split between everyone · (.+) each$/, (_, e) => " · 所有人平摊 · 每人 " + e),
    T(/ · Split between (\d+) people · (.+) each$/, (_, n, e) => " · " + n + " 人平摊 · 每人 " + e),
    T(/^Split between everyone · (.+) each$/, (_, e) => "所有人平摊 · 每人 " + e),
    T(/^Split between (.+) · (.+) each$/, (_, w, e) => w + " 平摊 · 每人 " + e),
    T(/^(\d+) people · (.+) each$/, (_, n, e) => n + " 人 · 每人 " + e),
    T(/^(\d+) people$/, (_, n) => n + " 人"),
    T(/^pays you (.+)$/, (_, a) => "付给你 " + a),
    T(/^owes (.+)$/, (_, a) => "欠 " + a),
    T(/^gets back (.+)$/, (_, a) => "应收回 " + a),
    T(/^about (.+) each$/, (_, a) => "约每人 " + a),
    T(/^Pay$/, () => "付给"),
    T(/^Switch (.+?) from (.+?) to (.+?)\?([\s\S]*)$/, (_, p, a, b, rest) => "把 " + p + " 从 " + a + " 换到 " + b + "？" +
      rest.replace(/Bills already added for (.+?) stay split the way they are\. New (.+?) bills will include you\./, (__, x, y) => x + " 已添加的账单保持原来的分摊方式。以后 " + y + " 的账单会算上你。")),
    T(/^(.+) is full\.$/, (_, c) => c + " 已经坐满了。"),
    T(/^Couldn't (switch cars|save|delete|remove|load the trip|read that receipt|read that screenshot): ([\s\S]*)$/, (_, w, m) =>
      ({ "switch cars": "换车失败：", save: "保存失败：", delete: "删除失败：", remove: "删除失败：", "load the trip": "加载失败：", "read that receipt": "读取收据失败：", "read that screenshot": "读取截图失败：" })[w] + m),
    // Pieces inside longer text
    T(/\bBedroom (\d+)/g, (_, n) => "卧室 " + n),
    T(/\bCar (\d+)/g, (_, n) => n + " 号车"),
    T(/\bFlight ([\w +]+?)(?= ·|$)/g, (_, n) => "航班 " + n),
    T(/\bvia (\w+)/g, (_, a) => "经停 " + a),
    T(/\b(\d+) stop\b/g, (_, n) => n + " 次中转"),
    T(/\b(\d+)h (\d+)m\b/g, (_, h, m) => h + "小时" + m + "分"),
    T(/^1 day$/, () => "1 天"), T(/^(\d+) days$/, (_, n) => n + " 天"),
    T(/\b(\d+) king beds?/g, (_, n) => n + " 张特大床"), T(/\b(\d+) queen beds?/g, (_, n) => n + " 张大床"),
    T(/\b(\d+) double beds?/g, (_, n) => n + " 张双人床"), T(/\b(\d+) single beds?/g, (_, n) => n + " 张单人床"),
    T(/\b(\d+) couples?\b/g, (_, n) => n + " 对情侣"), T(/\b(\d+) girls?\b/g, (_, n) => n + " 个女生"), T(/\b(\d+) guys?\b/g, (_, n) => n + " 个男生"),
    T(/^Seats\b/, () => "座位"), T(/ · driver$/, () => " · 司机"), T(/ · today$/, () => " · 今天"),
    T(/\bCouple\b/g, () => "情侣"),
    T(/^(Lodging \(Airbnb\)|Rental car|Car rental|Airbnb|Gas|Dinner|Lunch|Groceries|Lift tickets|Gear rental|Parking|Others|Other|Dinner & food)(?= ·)/, (_, c) => WORDS[c] || c),
    T(/ · paid by$/, () => " · 付款人"), T(/^paid by$/, () => "付款人"),
    T(/\b(Sun|Mon|Tue|Wed|Thu|Fri|Sat),? (Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) (\d{1,2})\b/g, (_, w, m, d) => MO[m] + "月" + d + "日 " + WD[w]),
    T(/\b(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) (\d{1,2})\b/g, (_, m, d) => MO[m] + "月" + d + "日"),
    T(/^(Sun|Mon|Tue|Wed|Thu|Fri|Sat)$/, (_, w) => WD[w]),
    T(/\b(\d{1,2}):(\d{2})\s?(AM|PM)\b/gi, (_, h, m, ap) => time(h, m, ap)),
    T(/\bSalt Lake City\b/g, () => "盐湖城")
  ];

  function translate(s) {
    if (lang !== "zh" || !s) return s;
    const lead = s.match(/^\s*/)[0], tail = s.match(/\s*$/)[0], core = s.trim();
    if (!core) return s;
    if (WORDS[core]) return lead + WORDS[core] + tail;
    let out = core;
    for (const [re, fn] of PATTERNS) out = out.replace(re, fn);
    return lead + out + tail;
  }
  window.tripT = translate;
  if (lang !== "zh") return finish();

  document.documentElement.lang = "zh-CN";
  const done = new WeakMap(); // node -> text we wrote, so we don't translate twice
  function doText(n) {
    if (!n.data.trim() || done.get(n) === n.data) return;
    const p = n.parentNode;
    if (!p || /^(SCRIPT|STYLE|TEXTAREA)$/.test(p.nodeName) || p.closest && p.closest("[data-no-i18n]")) return;
    const t = translate(n.data);
    done.set(n, t);
    if (t !== n.data) n.data = t;
  }
  function doEl(el) {
    for (const a of ["placeholder", "title", "aria-label", "alt"]) {
      const v = el.getAttribute && el.getAttribute(a);
      if (v) { const t = translate(v); if (t !== v) el.setAttribute(a, t); }
    }
  }
  function walk(root) {
    if (root.nodeType === 3) return doText(root);
    if (root.nodeType !== 1) return;
    doEl(root);
    const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
    let n;
    while ((n = w.nextNode())) n.nodeType === 3 ? doText(n) : doEl(n);
  }
  const start = () => {
    walk(document.body);
    new MutationObserver((list) => {
      for (const m of list) {
        if (m.type === "characterData") doText(m.target);
        else if (m.type === "attributes") doEl(m.target);
        else m.addedNodes.forEach(walk);
      }
    }).observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ["placeholder", "title", "aria-label"] });
  };
  if (document.body) start(); else document.addEventListener("DOMContentLoaded", start);
  // Pop-ups too
  const _confirm = window.confirm.bind(window), _alert = window.alert.bind(window);
  window.confirm = (m) => _confirm(translateMsg(m));
  window.alert = (m) => _alert(translateMsg(m));
  function translateMsg(m) {
    m = String(m);
    if (/^This looks like a bill that's already added/.test(m))
      return m.replace(/^This looks like a bill that's already added: “(.+?)”, (.+?)\.\n\nAdd it anyway\? Tap Cancel if it's the same bill, so nobody pays twice\.$/, (_, t, a) => "这笔账单好像已经加过了：“" + t + "”，" + a + "。\n\n还是要添加吗？如果是同一笔，请点取消，免得大家付两次。");
    if (/^Delete /.test(m)) return m.replace(/^Delete (.+)\? Everyone's balances will update\.$/, (_, x) => "删除 " + x + "？大家的余额会跟着更新。");
    return translate(m);
  }
  finish();

  function finish() {
    // The EN / 中文 switch
    const put = () => {
      const host = document.querySelector("[data-lang-switch]");
      if (!host || host.firstChild) return;
      host.setAttribute("data-no-i18n", "");
      host.innerHTML = '<button type="button" data-lang="en"' + (lang === "en" ? ' aria-pressed="true"' : "") + '>EN</button>' +
        '<button type="button" data-lang="zh"' + (lang === "zh" ? ' aria-pressed="true"' : "") + '>中文</button>';
      host.addEventListener("click", (ev) => {
        const b = ev.target.closest("[data-lang]");
        if (!b || b.dataset.lang === lang) return;
        localStorage.setItem(KEY, b.dataset.lang);
        location.reload();
      });
    };
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", put); else put();
  }
})();
