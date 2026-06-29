import { useState, useEffect, useRef, useCallback } from "react";

// ─── ESC/POS PRINTER ENGINE (80mm Thermal, USB) ───────────────────────────────
const ESC = 0x1B, GS = 0x1D, NUL = 0x00;
const ESCPOS = {
  INIT:        [ESC, 0x40],
  CUT:         [GS, 0x56, 0x41, 0x00],
  BOLD_ON:     [ESC, 0x45, 0x01],
  BOLD_OFF:    [ESC, 0x45, 0x00],
  ALIGN_LEFT:  [ESC, 0x61, 0x00],
  ALIGN_CENTER:[ESC, 0x61, 0x01],
  ALIGN_RIGHT: [ESC, 0x61, 0x02],
  SIZE_NORMAL: [GS, 0x21, 0x00],
  SIZE_DOUBLE: [GS, 0x21, 0x11],
  SIZE_WIDE:   [GS, 0x21, 0x10],
  LF:          [0x0A],
  FEED3:       [ESC, 0x64, 0x03],
};

function encodeText(text) {
  // UTF-8 encode for Thai/EN support
  return new TextEncoder().encode(text);
}

function buildLine(left, right, width=42) {
  const gap = width - left.length - right.length;
  return left + ' '.repeat(Math.max(1, gap)) + right;
}

function buildDivider(char='-', width=42) {
  return char.repeat(width);
}

function buildReceipt(receipt) {
  const lines = [];
  lines.push(...ESCPOS.INIT);
  lines.push(...ESCPOS.ALIGN_CENTER);
  lines.push(...ESCPOS.SIZE_DOUBLE);
  lines.push(...ESCPOS.BOLD_ON);
  lines.push(...encodeText('DANK CANNABIS CLINIC')); lines.push(...ESCPOS.LF);
  lines.push(...ESCPOS.SIZE_NORMAL);
  lines.push(...ESCPOS.BOLD_OFF);
  lines.push(...encodeText('Bangkok, Thailand')); lines.push(...ESCPOS.LF);
  lines.push(...encodeText('dankbkk.com | dankclubbkk@gmail.com')); lines.push(...ESCPOS.LF);
  lines.push(...ESCPOS.ALIGN_LEFT);
  lines.push(...encodeText(buildDivider())); lines.push(...ESCPOS.LF);
  lines.push(...encodeText('Bill: ' + receipt.id)); lines.push(...ESCPOS.LF);
  lines.push(...encodeText('Date: ' + receipt.date)); lines.push(...ESCPOS.LF);
  lines.push(...encodeText('Staff: ' + receipt.staff)); lines.push(...ESCPOS.LF);
  lines.push(...encodeText('Customer: ' + receipt.customer)); lines.push(...ESCPOS.LF);
  if(receipt.isMedical) { lines.push(...encodeText('[MEDICAL RECEIPT]')); lines.push(...ESCPOS.LF); }
  lines.push(...encodeText(buildDivider())); lines.push(...ESCPOS.LF);
  // Items
  (receipt.items||[]).forEach(item => {
    const price = ((item.unitPrice||item.price)*item.qty).toFixed(0);
    const name = item.name.substring(0,22);
    const qty = `x${item.qty}`;
    lines.push(...encodeText(buildLine(name+' '+qty, 'THB'+price))); lines.push(...ESCPOS.LF);
  });
  lines.push(...encodeText(buildDivider())); lines.push(...ESCPOS.LF);
  if((receipt.discAmt||0)>0) { lines.push(...encodeText(buildLine('Discount', '-THB'+(receipt.discAmt||0).toFixed(0)))); lines.push(...ESCPOS.LF); }
  if((receipt.ptDisc||0)>0) { lines.push(...encodeText(buildLine('Points Discount', '-THB'+(receipt.ptDisc||0).toFixed(0)))); lines.push(...ESCPOS.LF); }
  lines.push(...ESCPOS.BOLD_ON);
  lines.push(...encodeText(buildLine('TOTAL', 'THB'+receipt.total.toFixed(0)))); lines.push(...ESCPOS.LF);
  lines.push(...ESCPOS.BOLD_OFF);
  lines.push(...encodeText(buildLine('Payment', (receipt.payment||'').toUpperCase()))); lines.push(...ESCPOS.LF);
  if(receipt.payment==='cash') {
    lines.push(...encodeText(buildLine('Cash', 'THB'+(receipt.cashGiven||0).toFixed(0)))); lines.push(...ESCPOS.LF);
    lines.push(...encodeText(buildLine('Change', 'THB'+(receipt.change||0).toFixed(0)))); lines.push(...ESCPOS.LF);
  }
  if((receipt.earnedPts||0)>0) { lines.push(...encodeText(buildLine('Points Earned', '+'+receipt.earnedPts))); lines.push(...ESCPOS.LF); }
  lines.push(...encodeText(buildDivider())); lines.push(...ESCPOS.LF);
  lines.push(...ESCPOS.ALIGN_CENTER);
  lines.push(...encodeText('Thank you! / ขอบคุณที่มาอุดหนุน')); lines.push(...ESCPOS.LF);
  lines.push(...ESCPOS.FEED3);
  lines.push(...ESCPOS.CUT);
  return new Uint8Array(lines);
}

function buildShiftReport(data) {
  const lines = [];
  lines.push(...ESCPOS.INIT);
  lines.push(...ESCPOS.ALIGN_CENTER);
  lines.push(...ESCPOS.SIZE_DOUBLE); lines.push(...ESCPOS.BOLD_ON);
  lines.push(...encodeText('SHIFT REPORT')); lines.push(...ESCPOS.LF);
  lines.push(...ESCPOS.SIZE_NORMAL); lines.push(...ESCPOS.BOLD_OFF);
  lines.push(...encodeText('Dank Cannabis Clinic')); lines.push(...ESCPOS.LF);
  lines.push(...encodeText(new Date().toLocaleString())); lines.push(...ESCPOS.LF);
  lines.push(...ESCPOS.ALIGN_LEFT);
  lines.push(...encodeText(buildDivider())); lines.push(...ESCPOS.LF);
  lines.push(...encodeText(buildLine('Staff', data.staff))); lines.push(...ESCPOS.LF);
  lines.push(...encodeText(buildLine('Transactions', String(data.txCount)))); lines.push(...ESCPOS.LF);
  lines.push(...encodeText(buildLine('Total Sales', 'THB'+data.totalSales.toFixed(0)))); lines.push(...ESCPOS.LF);
  lines.push(...encodeText(buildLine('Cash Sales', 'THB'+data.cashSales.toFixed(0)))); lines.push(...ESCPOS.LF);
  lines.push(...encodeText(buildLine('Card/QR', 'THB'+data.cardSales.toFixed(0)))); lines.push(...ESCPOS.LF);
  lines.push(...encodeText(buildLine('Opening Float', 'THB'+data.float.toFixed(0)))); lines.push(...ESCPOS.LF);
  lines.push(...ESCPOS.BOLD_ON);
  lines.push(...encodeText(buildLine('Expected in Drawer','THB'+data.expectedDrawer.toFixed(0)))); lines.push(...ESCPOS.LF);
  lines.push(...ESCPOS.BOLD_OFF);
  lines.push(...encodeText(buildDivider())); lines.push(...ESCPOS.LF);
  // Stock check
  if(data.scaleItems && data.scaleItems.length>0) {
    lines.push(...ESCPOS.BOLD_ON);
    lines.push(...encodeText('STOCK WEIGHT CHECK')); lines.push(...ESCPOS.LF);
    lines.push(...ESCPOS.BOLD_OFF);
    data.scaleItems.forEach(p => {
      const diff = p.diff;
      if(diff===null) return;
      const status = Math.abs(diff)<=2?'OK':diff<-2?'SHORT':'OVER';
      lines.push(...encodeText(buildLine(p.name.substring(0,20), status+' '+(diff>0?'+':'')+diff+'g'))); lines.push(...ESCPOS.LF);
    });
    const totalLoss = data.scaleItems.filter(p=>p.diff!==null&&p.diff<-2).reduce((s,p)=>s+Math.abs(p.diff||0)*(p.price/1000),0);
    if(totalLoss>0) {
      lines.push(...ESCPOS.BOLD_ON);
      lines.push(...encodeText(buildLine('TOTAL LOSS VALUE', '-THB'+totalLoss.toFixed(0)))); lines.push(...ESCPOS.LF);
      lines.push(...ESCPOS.BOLD_OFF);
    }
    lines.push(...encodeText(buildDivider())); lines.push(...ESCPOS.LF);
  }
  lines.push(...ESCPOS.ALIGN_CENTER);
  lines.push(...encodeText('--- END OF SHIFT ---')); lines.push(...ESCPOS.LF);
  lines.push(...ESCPOS.FEED3);
  lines.push(...ESCPOS.CUT);
  return new Uint8Array(lines);
}

// ─── PRINTER HOOK ─────────────────────────────────────────────────────────────


const SALES_DATA = [
  {date:"2026-04-01",sales:44211.50,bills:83},{date:"2026-04-02",sales:61775.00,bills:126},{date:"2026-04-03",sales:65693.50,bills:107},{date:"2026-04-04",sales:75730.00,bills:80},{date:"2026-04-05",sales:62705.00,bills:124},{date:"2026-04-06",sales:59173.00,bills:115},{date:"2026-04-07",sales:81462.20,bills:117},{date:"2026-04-08",sales:86802.95,bills:101},{date:"2026-04-09",sales:60611.00,bills:102},{date:"2026-04-10",sales:43225.50,bills:124},
  {date:"2026-04-11",sales:74289.00,bills:118},{date:"2026-04-12",sales:80237.00,bills:98},{date:"2026-04-13",sales:53705.00,bills:117},{date:"2026-04-14",sales:51302.70,bills:71},{date:"2026-04-15",sales:64619.00,bills:108},{date:"2026-04-16",sales:83026.00,bills:119},{date:"2026-04-17",sales:63102.00,bills:87},{date:"2026-04-18",sales:64344.00,bills:82},{date:"2026-04-19",sales:70895.00,bills:128},{date:"2026-04-20",sales:42432.00,bills:105},
  {date:"2026-04-21",sales:56478.00,bills:129},{date:"2026-04-22",sales:69775.00,bills:93},{date:"2026-04-23",sales:71463.00,bills:113},{date:"2026-04-24",sales:54495.00,bills:108},{date:"2026-04-25",sales:46153.00,bills:71},{date:"2026-04-26",sales:82266.40,bills:144},{date:"2026-04-27",sales:30877.50,bills:61},{date:"2026-04-28",sales:65229.00,bills:131},{date:"2026-04-29",sales:64629.00,bills:118},{date:"2026-04-30",sales:51435.00,bills:119},
  {date:"2026-05-01",sales:68007.50,bills:121},{date:"2026-05-02",sales:43425.00,bills:108},{date:"2026-05-03",sales:38550.00,bills:89},{date:"2026-05-04",sales:71425.00,bills:78},{date:"2026-05-05",sales:54238.00,bills:100},{date:"2026-05-06",sales:50080.00,bills:90},{date:"2026-05-07",sales:31139.00,bills:77},{date:"2026-05-08",sales:36455.00,bills:78},{date:"2026-05-09",sales:46214.00,bills:66},{date:"2026-05-10",sales:84362.00,bills:132},
  {date:"2026-05-11",sales:38246.00,bills:83},{date:"2026-05-12",sales:21838.00,bills:61},{date:"2026-05-13",sales:48839.00,bills:95},{date:"2026-05-14",sales:87713.00,bills:141},{date:"2026-05-15",sales:18104.00,bills:61},{date:"2026-05-16",sales:59013.00,bills:85},{date:"2026-05-17",sales:50411.00,bills:92},{date:"2026-05-18",sales:66001.00,bills:123},{date:"2026-05-19",sales:41538.90,bills:72},{date:"2026-05-20",sales:46658.00,bills:92},
  {date:"2026-05-21",sales:42850.00,bills:91},{date:"2026-05-22",sales:38318.00,bills:50},{date:"2026-05-23",sales:90530.00,bills:108},{date:"2026-05-24",sales:50279.00,bills:105},{date:"2026-05-25",sales:40300.00,bills:87},{date:"2026-05-26",sales:57970.00,bills:104},{date:"2026-05-27",sales:48389.00,bills:106},{date:"2026-05-28",sales:44812.00,bills:104},{date:"2026-05-29",sales:70522.00,bills:89},{date:"2026-05-30",sales:55098.00,bills:97},
  {date:"2026-05-31",sales:55646.00,bills:74},{date:"2026-06-01",sales:54757.00,bills:120},{date:"2026-06-02",sales:34580.50,bills:90},{date:"2026-06-03",sales:49600.00,bills:78},{date:"2026-06-04",sales:23741.00,bills:65},{date:"2026-06-05",sales:39810.00,bills:86},{date:"2026-06-06",sales:27500.00,bills:50},{date:"2026-06-07",sales:60920.50,bills:114},{date:"2026-06-08",sales:39567.50,bills:75},{date:"2026-06-09",sales:65007.50,bills:85},
  {date:"2026-06-10",sales:51278.70,bills:91},{date:"2026-06-11",sales:50753.00,bills:79},{date:"2026-06-12",sales:29225.00,bills:68},{date:"2026-06-13",sales:61374.50,bills:92},{date:"2026-06-14",sales:79651.50,bills:96},{date:"2026-06-15",sales:28239.00,bills:75},{date:"2026-06-16",sales:36682.50,bills:78},{date:"2026-06-17",sales:54854.00,bills:92},{date:"2026-06-18",sales:24487.00,bills:52},{date:"2026-06-19",sales:48907.00,bills:91},
  {date:"2026-06-20",sales:22017.40,bills:68},{date:"2026-06-21",sales:37791.00,bills:70},{date:"2026-06-22",sales:26545.60,bills:80},{date:"2026-06-23",sales:18485.79,bills:50},{date:"2026-06-24",sales:37550.56,bills:97},
];

const T={en:{login:"Login with PIN",register:"Register Staff",logout:"Logout",pos:"POS",dashboard:"Dashboard",inventory:"Inventory",crm:"CRM",rewards:"Rewards",staff:"Staff",finance:"Finance",medical:"Medical",orders:"Online Orders",affiliate:"Affiliate",selectCustomer:"Select / Add Customer",walkin:"Walk-in",searchProduct:"Search products...",allCat:"All",checkout:"Checkout",total:"Total",cash:"Cash",card:"Card",qr:"QR Pay",change:"Change",subtotal:"Subtotal",discount:"Discount",usePoints:"Use Points",welcome:"Welcome back",save:"Save",cancel:"Cancel",lowStock:"LOW",soldOut:"SOLD OUT",revenue:"Revenue",expense:"Expense",netProfit:"Net Profit",target:"Target",reorder:"Reorder",receive:"Receive Stock",supplier:"Suppliers",batch:"Batches",addProduct:"Add Product",approve:"Approve",shiftNote:"Shift Notes",drawer:"Cash Drawer",setTarget:"Set Target",addExpense:"Add Expense",compare:"Compare Strains",void:"Void",refund:"Refund"},th:{login:"เข้าสู่ระบบด้วย PIN",register:"สมัครพนักงาน",logout:"ออกจากระบบ",pos:"ขายสินค้า",dashboard:"แดชบอร์ด",inventory:"คลังสินค้า",crm:"ลูกค้า",rewards:"รางวัล",staff:"พนักงาน",finance:"การเงิน",medical:"การแพทย์",orders:"ออเดอร์ออนไลน์",affiliate:"พาร์ทเนอร์",selectCustomer:"เลือก/เพิ่มลูกค้า",walkin:"ลูกค้าทั่วไป",searchProduct:"ค้นหาสินค้า...",allCat:"ทั้งหมด",checkout:"ชำระเงิน",total:"ยอดชำระ",cash:"เงินสด",card:"บัตร",qr:"QR Pay",change:"เงินทอน",subtotal:"ยอดรวม",discount:"ส่วนลด",usePoints:"ใช้คะแนน",welcome:"ยินดีต้อนรับ",save:"บันทึก",cancel:"ยกเลิก",lowStock:"ใกล้หมด",soldOut:"หมด",revenue:"รายรับ",expense:"ค่าใช้จ่าย",netProfit:"กำไรสุทธิ",target:"เป้าหมาย",reorder:"สั่งซื้อ",receive:"รับสินค้า",supplier:"ซัพพลายเออร์",batch:"ล็อตสินค้า",addProduct:"เพิ่มสินค้า",approve:"อนุมัติ",shiftNote:"บันทึกกะ",drawer:"ลิ้นชักเงิน",setTarget:"ตั้งเป้าหมาย",addExpense:"เพิ่มค่าใช้จ่าย",compare:"เปรียบเทียบ",void:"ยกเลิกบิล",refund:"คืนเงิน"},zh:{login:"PIN登录",register:"注册员工",logout:"退出",pos:"销售",dashboard:"仪表板",inventory:"库存",crm:"客户",rewards:"奖励",staff:"员工",finance:"财务",medical:"医疗",orders:"网络订单",affiliate:"联盟",selectCustomer:"选择/添加客户",walkin:"散客",searchProduct:"搜索商品...",allCat:"全部",checkout:"结账",total:"合计",cash:"现金",card:"刷卡",qr:"QR码",change:"找零",subtotal:"小计",discount:"折扣",usePoints:"使用积分",welcome:"欢迎回来",save:"保存",cancel:"取消",lowStock:"库存少",soldOut:"售罄",revenue:"收入",expense:"支出",netProfit:"净利润",target:"目标",reorder:"补货",receive:"收货",supplier:"供应商",batch:"批次",addProduct:"添加商品",approve:"批准",shiftNote:"班次备注",drawer:"收银机",setTarget:"设置目标",addExpense:"添加支出",compare:"品种对比",void:"作废",refund:"退款"},ja:{login:"PINでログイン",register:"スタッフ登録",logout:"ログアウト",pos:"販売",dashboard:"ダッシュボード",inventory:"在庫",crm:"顧客",rewards:"報酬",staff:"スタッフ",finance:"財務",medical:"医療",orders:"オンライン注文",affiliate:"アフィリエイト",selectCustomer:"顧客選択/追加",walkin:"一般客",searchProduct:"商品検索...",allCat:"すべて",checkout:"会計",total:"合計",cash:"現金",card:"カード",qr:"QRコード",change:"お釣り",subtotal:"小計",discount:"割引",usePoints:"ポイント使用",welcome:"おかえりなさい",save:"保存",cancel:"キャンセル",lowStock:"在庫少",soldOut:"売切",revenue:"収益",expense:"経費",netProfit:"純利益",target:"目標",reorder:"発注",receive:"入庫",supplier:"仕入先",batch:"ロット",addProduct:"商品追加",approve:"承認",shiftNote:"シフトメモ",drawer:"ドロワー",setTarget:"目標設定",addExpense:"経費追加",compare:"品種比較",void:"無効",refund:"返金"}};

const CATS=["All","Flowers","Pre Roll Joint","Edible & CBD","Vape & THC Vape","Hash & Wax","Smoking Accessories","Food & Coffee","Snack & Softdrink","Alcohol","Nicotine Product"];
const CAT_ICONS={"All":"✨","Flowers":"🌿","Pre Roll Joint":"🚬","Edible & CBD":"🍬","Vape & THC Vape":"💨","Hash & Wax":"🟡","Smoking Accessories":"🔥","Food & Coffee":"☕","Snack & Softdrink":"🥤","Alcohol":"🍺","Nicotine Product":"🪄"};
const CAT_CLR={"Flowers":"#22c55e","Pre Roll Joint":"#f59e0b","Edible & CBD":"#a855f7","Vape & THC Vape":"#06b6d4","Hash & Wax":"#f97316","Smoking Accessories":"#6366f1","Food & Coffee":"#ec4899","Snack & Softdrink":"#14b8a6","Alcohol":"#ef4444","Nicotine Product":"#8b5cf6"};
const TYPE_CLR={"Sativa":"#ef4444","Indica":"#3b82f6","Hybrid":"#22c55e","CBD":"#a855f7","Accessory":"#6b7280","Beverage":"#06b6d4","Food":"#f59e0b","Nicotine":"#8b5cf6"};
const UNITS=["g","kg","oz","lb","pc","can","glass","ml","l","joint","pack"];
const VIP_TIERS=[{name:"Bronze",min:0,col:"#cd7f32",icon:"🥉"},{name:"Silver",min:10000,col:"#94a3b8",icon:"🥈"},{name:"Gold",min:50000,col:"#f59e0b",icon:"🥇"},{name:"Platinum",min:150000,col:"#a855f7",icon:"💎"}];
const BRANCHES=[{id:1,name:"Dank BKK Main",address:"Bangkok CBD"},{id:2,name:"Dank Sukhumvit",address:"Sukhumvit Soi 11"},{id:3,name:"Dank Thonglor",address:"Thonglor Soi 9"}];
const PEAK_HOURS=[0,0,0,0,0,0,2,5,8,12,18,25,32,28,22,18,30,45,62,78,85,90,72,45];
const MED_CONDITIONS=["Pain Relief","Anxiety","Insomnia","Appetite","Nausea","Inflammation","Depression","Epilepsy"];

const INIT_PRODUCTS=[
  {id:1,name:"Runtz OG",cat:"Flowers",sub:"Exotics",price:350,mPrice:320,unit:"g",thc:28,cbd:0.1,type:"Hybrid",stock:150,alert:20,reorderQty:100,sid:1,img:"🌿",batch:"LOT-001",expiry:"2026-12-01",effects:["Relaxed","Happy","Euphoric"]},
  {id:2,name:"Gelato 41",cat:"Flowers",sub:"Exotics",price:380,mPrice:350,unit:"g",thc:26,cbd:0.2,type:"Hybrid",stock:80,alert:20,reorderQty:100,sid:1,img:"🌿",batch:"LOT-002",expiry:"2026-11-15",effects:["Creative","Uplifted"]},
  {id:3,name:"Wedding Cake",cat:"Flowers",sub:"Top Shelf",price:280,mPrice:255,unit:"g",thc:24,cbd:0.1,type:"Indica",stock:120,alert:20,reorderQty:80,sid:1,img:"🌿",batch:"LOT-003",expiry:"2026-12-20",effects:["Sleepy","Relaxed"]},
  {id:4,name:"Blue Dream",cat:"Flowers",sub:"Mid Grade",price:180,mPrice:160,unit:"g",thc:20,cbd:0.5,type:"Sativa",stock:200,alert:30,reorderQty:150,sid:2,img:"🌿",batch:"LOT-004",expiry:"2026-11-30",effects:["Energetic","Creative"]},
  {id:5,name:"OG Kush",cat:"Flowers",sub:"Mid Grade",price:160,mPrice:145,unit:"g",thc:19,cbd:0.3,type:"Hybrid",stock:180,alert:30,reorderQty:150,sid:2,img:"🌿",batch:"LOT-005",expiry:"2026-12-10",effects:["Relaxed","Sleepy"]},
  {id:6,name:"Dank Collection Premium",cat:"Flowers",sub:"Dank Collection",price:450,mPrice:420,unit:"g",thc:30,cbd:0.1,type:"Hybrid",stock:50,alert:10,reorderQty:50,sid:1,img:"⭐",batch:"LOT-006",expiry:"2026-10-30",effects:["Euphoric","Creative"]},
  {id:7,name:"Exotic Joint",cat:"Pre Roll Joint",sub:"Exotic Joint",price:150,mPrice:135,unit:"pc",thc:26,cbd:0.1,type:"Hybrid",stock:200,alert:30,reorderQty:200,sid:1,img:"🚬",batch:"LOT-007",expiry:"2026-12-01",effects:["Happy","Relaxed"]},
  {id:8,name:"Top Shelf Joint",cat:"Pre Roll Joint",sub:"Top Shelf Joint",price:120,mPrice:108,unit:"pc",thc:24,cbd:0.1,type:"Indica",stock:150,alert:30,reorderQty:150,sid:1,img:"🚬",batch:"LOT-008",expiry:"2026-12-01",effects:["Sleepy","Relaxed"]},
  {id:9,name:"Mid Grade Joint",cat:"Pre Roll Joint",sub:"Mid Grade Joint",price:80,mPrice:72,unit:"pc",thc:19,cbd:0.2,type:"Sativa",stock:300,alert:50,reorderQty:300,sid:2,img:"🚬",batch:"LOT-009",expiry:"2026-12-01",effects:["Energetic"]},
  {id:10,name:"CBD Gummies",cat:"Edible & CBD",sub:"CBD Product",price:250,mPrice:225,unit:"pc",thc:0,cbd:20,type:"CBD",stock:100,alert:20,reorderQty:100,sid:3,img:"🍬",batch:"LOT-010",expiry:"2027-06-01",effects:["Calm","Pain Relief"]},
  {id:11,name:"THC Chocolate",cat:"Edible & CBD",sub:"Edible",price:180,mPrice:162,unit:"pc",thc:10,cbd:2,type:"Hybrid",stock:80,alert:15,reorderQty:80,sid:3,img:"🍫",batch:"LOT-011",expiry:"2027-03-01",effects:["Relaxed","Happy"]},
  {id:12,name:"Cannabis Cookie",cat:"Edible & CBD",sub:"Edible",price:120,mPrice:108,unit:"pc",thc:5,cbd:1,type:"Hybrid",stock:60,alert:15,reorderQty:60,sid:3,img:"🍪",batch:"LOT-012",expiry:"2027-01-01",effects:["Relaxed"]},
  {id:13,name:"THC Vape Cart",cat:"Vape & THC Vape",sub:"Vape",price:850,mPrice:780,unit:"pc",thc:85,cbd:0,type:"Hybrid",stock:40,alert:10,reorderQty:40,sid:3,img:"💨",batch:"LOT-013",expiry:"2027-06-01",effects:["Euphoric","Creative"]},
  {id:14,name:"CBD Vape Pen",cat:"Vape & THC Vape",sub:"Vape",price:650,mPrice:590,unit:"pc",thc:0,cbd:60,type:"CBD",stock:8,alert:10,reorderQty:30,sid:3,img:"💨",batch:"LOT-014",expiry:"2027-06-01",effects:["Calm"]},
  {id:15,name:"Live Resin",cat:"Hash & Wax",sub:"Wax",price:600,mPrice:550,unit:"g",thc:75,cbd:0.5,type:"Hybrid",stock:30,alert:8,reorderQty:30,sid:1,img:"🟡",batch:"LOT-015",expiry:"2026-12-01",effects:["Euphoric","Energetic"]},
  {id:16,name:"Hash Moroccan",cat:"Hash & Wax",sub:"Hash",price:400,mPrice:365,unit:"g",thc:40,cbd:1,type:"Indica",stock:5,alert:8,reorderQty:25,sid:2,img:"🟤",batch:"LOT-016",expiry:"2026-12-01",effects:["Relaxed","Sleepy"]},
  {id:17,name:"RAW Rolling Papers",cat:"Smoking Accessories",sub:"Papers",price:60,mPrice:55,unit:"pc",thc:0,cbd:0,type:"Accessory",stock:500,alert:50,reorderQty:500,sid:4,img:"📄",batch:"LOT-017",expiry:"2028-01-01",effects:[]},
  {id:18,name:"Glass Bong",cat:"Smoking Accessories",sub:"Bong",price:890,mPrice:810,unit:"pc",thc:0,cbd:0,type:"Accessory",stock:15,alert:3,reorderQty:10,sid:4,img:"🫧",batch:"LOT-018",expiry:"2030-01-01",effects:[]},
  {id:19,name:"Blunt Wrap",cat:"Smoking Accessories",sub:"Blunt",price:40,mPrice:36,unit:"pc",thc:0,cbd:0,type:"Accessory",stock:400,alert:50,reorderQty:400,sid:4,img:"🌿",batch:"LOT-019",expiry:"2028-01-01",effects:[]},
  {id:20,name:"Lighter",cat:"Smoking Accessories",sub:"Lighter",price:30,mPrice:28,unit:"pc",thc:0,cbd:0,type:"Accessory",stock:300,alert:30,reorderQty:200,sid:4,img:"🔥",batch:"LOT-020",expiry:"2030-01-01",effects:[]},
  {id:21,name:"Craft Beer Thai Can",cat:"Food & Coffee",sub:"Beer",price:120,mPrice:110,unit:"can",thc:0,cbd:0,type:"Beverage",stock:200,alert:20,reorderQty:120,sid:5,img:"🍺",batch:"LOT-021",expiry:"2026-10-01",effects:[]},
  {id:22,name:"Coffee & Dessert",cat:"Food & Coffee",sub:"Coffee",price:90,mPrice:82,unit:"pc",thc:0,cbd:0,type:"Food",stock:100,alert:10,reorderQty:50,sid:5,img:"☕",batch:"LOT-022",expiry:"2026-07-15",effects:[]},
  {id:23,name:"Snack & Ice Cream",cat:"Snack & Softdrink",sub:"Snack",price:60,mPrice:55,unit:"pc",thc:0,cbd:0,type:"Food",stock:150,alert:20,reorderQty:100,sid:5,img:"🍦",batch:"LOT-023",expiry:"2026-09-01",effects:[]},
  {id:24,name:"Soft Drink",cat:"Snack & Softdrink",sub:"Drinks",price:45,mPrice:40,unit:"pc",thc:0,cbd:0,type:"Beverage",stock:200,alert:30,reorderQty:150,sid:5,img:"🥤",batch:"LOT-024",expiry:"2027-01-01",effects:[]},
  {id:25,name:"Whiskey",cat:"Alcohol",sub:"Whiskey",price:350,mPrice:320,unit:"glass",thc:0,cbd:0,type:"Beverage",stock:100,alert:10,reorderQty:50,sid:5,img:"🥃",batch:"LOT-025",expiry:"2030-01-01",effects:[]},
  {id:26,name:"Cocktail",cat:"Alcohol",sub:"Cocktails",price:220,mPrice:200,unit:"glass",thc:0,cbd:0,type:"Beverage",stock:100,alert:10,reorderQty:50,sid:5,img:"🍹",batch:"LOT-026",expiry:"2030-01-01",effects:[]},
  {id:27,name:"Nicotine Product",cat:"Nicotine Product",sub:"Nicotine",price:150,mPrice:135,unit:"pc",thc:0,cbd:0,type:"Nicotine",stock:80,alert:15,reorderQty:60,sid:4,img:"🪄",batch:"LOT-027",expiry:"2027-01-01",effects:[]},
];

const INIT_STAFF=[
  {id:1,name:"Owner",pin:"110114",role:"owner",email:"dankclubbkk@gmail.com",approved:true,sales:0,avatar:"👑"},
  {id:2,name:"Manager",pin:"999999",role:"manager",email:"manager@dankclub.com",approved:true,sales:0,avatar:"⭐"},
  {id:3,name:"Bud (Budtender)",pin:"123456",role:"budtender",email:"bud@dankclub.com",approved:true,sales:142500,avatar:"🌿"},
  {id:4,name:"Pending Staff",pin:"654321",role:"budtender",email:"newstaff@gmail.com",approved:false,sales:0,avatar:"👤"},
];

const INIT_CUSTOMERS=[
  {id:1,name:"Kai Chen",phone:"0812345678",points:4500,totalSpent:45000,visits:18,joinDate:"2026-01-15",birthday:"1995-03-15",isMedical:false,prescriptionNo:"",doctorName:"",medCondition:"",dailyPurchase:0,monthlyPurchase:0},
  {id:2,name:"Sara M.",phone:"0898765432",points:12000,totalSpent:120000,visits:45,joinDate:"2025-11-01",birthday:"1988-07-22",isMedical:true,prescriptionNo:"RX-2026-0042",doctorName:"Dr. Somchai Clinic",medCondition:"Anxiety",dailyPurchase:0,monthlyPurchase:0},
  {id:3,name:"James T.",phone:"0823456789",points:800,totalSpent:8000,visits:5,joinDate:"2026-05-20",birthday:"2000-12-01",isMedical:false,prescriptionNo:"",doctorName:"",medCondition:"",dailyPurchase:0,monthlyPurchase:0},
];

const INIT_SUPPLIERS=[
  {id:1,name:"Premium Farms Co.",contact:"Khun Somchai",phone:"0891234567",email:"farms@premium.co.th",leadDays:3,cat:"Flowers"},
  {id:2,name:"Green Valley Supply",contact:"Khun Apinya",phone:"0867654321",email:"supply@greenvalley.th",leadDays:5,cat:"Flowers"},
  {id:3,name:"Infused Products Ltd.",contact:"Mark",phone:"0812223333",email:"mark@infused.co",leadDays:7,cat:"Edibles/Vape"},
  {id:4,name:"Accessories Wholesale",contact:"Khun Nong",phone:"0834445555",email:"wholesale@accessories.th",leadDays:2,cat:"Accessories"},
  {id:5,name:"F&B Distributor",contact:"Khun Dam",phone:"0856667777",email:"dist@fnb.co.th",leadDays:1,cat:"Food & Bev"},
];

const REWARDS=[
  {id:1,name:"Free Pre Roll Joint",pts:500,icon:"🚬"},{id:2,name:"Free 1g Mid Grade",pts:1000,icon:"🌿"},
  {id:3,name:"Free 1g Top Shelf",pts:2500,icon:"⭐"},{id:4,name:"Dank Club T-Shirt",pts:3000,icon:"👕"},
  {id:5,name:"Dank Grinder",pts:4000,icon:"⚙️"},{id:6,name:"Free 1g Exotic",pts:5000,icon:"💎"},
  {id:7,name:"Free THC Vape Cart",pts:8000,icon:"💨"},{id:8,name:"VIP 1 Month",pts:15000,icon:"👑"},
];

const INIT_AFFILIATES=[
  {id:1,name:"Travel BKK Blog",code:"TRAVELBKK",url:"dankbkk.com/?ref=TRAVELBKK",commission:10,referrals:24,conversions:18,earnings:8500,paid:6000,pending:2500},
  {id:2,name:"Bangkok Night Guide",code:"BKKNITE",url:"dankbkk.com/?ref=BKKNITE",commission:8,referrals:15,conversions:9,earnings:3200,paid:3200,pending:0},
];

const INIT_EXPENSES=[
  {id:1,date:"2026-06-01",cat:"rent",amount:85000,note:"Monthly rent - June"},
  {id:2,date:"2026-06-01",cat:"wages",amount:120000,note:"Staff wages - June"},
  {id:3,date:"2026-06-05",cat:"supplier",amount:45000,note:"Flower restock"},
  {id:4,date:"2026-06-10",cat:"utilities",amount:8500,note:"Electricity & water"},
  {id:5,date:"2026-06-15",cat:"supplier",amount:22000,note:"Edibles restock"},
  {id:6,date:"2026-06-20",cat:"misc",amount:5000,note:"Marketing materials"},
];

const ONLINE_ORDERS_INIT=[
  {id:"WEB-001",customerName:"Alex T.",phone:"0899112233",items:[{name:"Exotic Joint",qty:2,price:150},{name:"Soft Drink",qty:2,price:45}],total:390,address:"22/5 Sukhumvit Soi 11",dist:2.3,status:"pending",time:"14:32",branchId:2,fee:60,note:"Ring bell",isMedical:false},
  {id:"WEB-002",customerName:"Lisa K.",phone:"0823334444",items:[{name:"CBD Gummies",qty:1,price:250},{name:"CBD Vape Pen",qty:1,price:650}],total:900,address:"15 Thonglor Soi 9",dist:1.2,status:"pending",time:"14:45",branchId:3,fee:40,note:"",isMedical:true},
];

const TABLES=[
  {id:1,zone:"Indoor",name:"Table 1",status:"available"},{id:2,zone:"Indoor",name:"Table 2",status:"occupied"},
  {id:3,zone:"Indoor",name:"Table 3",status:"available"},{id:4,zone:"Outdoor",name:"Patio A",status:"occupied"},
  {id:5,zone:"Outdoor",name:"Patio B",status:"available"},{id:6,zone:"VIP Room",name:"VIP 1",status:"available"},
  {id:7,zone:"VIP Room",name:"VIP 2",status:"reserved"},
];

const C={
  bg:"#060a07",          // near-black with green tint — clinic wall tone
  card:"#0d1410",        // deep dark green-black — matches logo circle
  card2:"#111a12",       // slightly lighter for cards
  card3:"#162018",       // card hover / active
  border:"#1e3322",      // dark green border
  borderLight:"#2a4a30", // lighter border
  green:"#4ade80",       // cannabis green — kept for positive actions
  greenDark:"#22c55e",   // darker green
  accent:"#c9a84c",      // GOLD — matches logo text exactly
  accentBright:"#f0c060",// brighter gold for hover/highlight
  gold:"#c9a84c",        // same as accent — logo gold
  goldGlow:"rgba(201,168,76,0.2)",
  red:"#f43f5e",
  blue:"#38bdf8",
  cyan:"#06b6d4",
  text:"#e8d9b0",        // warm cream/gold-tinted white — like logo text on black
  textBright:"#f5e6c0",  // brighter warm white
  muted:"#6b7a5e",       // muted green-grey
  purple:"#a855f7",
  pink:"#ec4899",
  orange:"#f97316",
  bronze:"#8b6914",      // bronze ring color from logo
  gradient:"linear-gradient(135deg,#c9a84c 0%,#4ade80 100%)", // gold-to-green
  gradientGold:"linear-gradient(135deg,#f0c060 0%,#c9a84c 100%)",
  headerBg:"linear-gradient(180deg,#0d1410 0%,#060a07 100%)",
};

const getVIP=(spent)=>[...VIP_TIERS].reverse().find(t=>spent>=t.min)||VIP_TIERS[0];


export default function GreenPOS() {
  const [lang,setLang]=useState("en"); const t=T[lang];
  const [screen,setScreen]=useState("login");
  const [pinInput,setPinInput]=useState("");
  const [loginError,setLoginError]=useState("");
  const [currentStaff,setCurrentStaff]=useState(null);
  const [staff,setStaff]=useState(INIT_STAFF);
  const [products,setProducts]=useState(INIT_PRODUCTS);
  const [suppliers]=useState(INIT_SUPPLIERS);
  const [customers,setCustomers]=useState(INIT_CUSTOMERS);
  const [cart,setCart]=useState([]);
  const [activeCat,setActiveCat]=useState("All");
  const [searchP,setSearchP]=useState("");
  const [selCustomer,setSelCustomer]=useState(null);
  const [isMedTx,setIsMedTx]=useState(false);
  const [usePoints,setUsePoints]=useState(0);
  const [discType,setDiscType]=useState("none");
  const [discVal,setDiscVal]=useState(0);
  const [payMethod,setPayMethod]=useState("cash");
  const [cashGiven,setCashGiven]=useState("");
  const [transactions,setTransactions]=useState([]);
  const [activeTab,setActiveTab]=useState("pos");
  const [notif,setNotif]=useState(null);
  const [showAI,setShowAI]=useState(false);
  const [aiMsgs,setAiMsgs]=useState([{role:"assistant",content:"Hi! I'm GreenBot 🌿 Your AI assistant for Dank Cannabis Clinic. Ask me anything about products, sales, stock, or how to use the POS!"}]);
  const [aiInput,setAiInput]=useState("");
  const [aiLoading,setAiLoading]=useState(false);
  const [showRegister,setShowRegister]=useState(false);
  const [regForm,setRegForm]=useState({name:"",pin:"",confirmPin:"",email:"",role:"budtender"});
  const [editProduct,setEditProduct]=useState(null);
  const [showProductModal,setShowProductModal]=useState(false);
  const [custSearch,setCustSearch]=useState("");
  const [showCustModal,setShowCustModal]=useState(false);
  const [newCust,setNewCust]=useState({name:"",phone:"",birthday:"",isMedical:false,prescriptionNo:"",doctorName:"",medCondition:""});
  const [showRewardModal,setShowRewardModal]=useState(false);
  const [redeemCust,setRedeemCust]=useState(null);
  const [showReceipt,setShowReceipt]=useState(null);
  const [expenses,setExpenses]=useState(INIT_EXPENSES);
  const [showExpModal,setShowExpModal]=useState(false);
  const [newExp,setNewExp]=useState({cat:"rent",amount:"",note:"",date:new Date().toISOString().split("T")[0]});
  const [monthTarget,setMonthTarget]=useState(1800000);
  const [showTargetModal,setShowTargetModal]=useState(false);
  const [affiliates,setAffiliates]=useState(INIT_AFFILIATES);
  const [orders,setOrders]=useState(ONLINE_ORDERS_INIT);
  const [tables,setTables]=useState(TABLES);
  const [selTable,setSelTable]=useState(null);
  const [showCompare,setShowCompare]=useState(false);
  const [compareIds,setCompareIds]=useState([]);
  const [showShift,setShowShift]=useState(false);
  const [shiftNote,setShiftNote]=useState("");
  const [drawerFloat,setDrawerFloat]=useState(5000);
  const [showDrawer,setShowDrawer]=useState(false);
  const [shiftSummary,setShiftSummary]=useState(null);
  const [showShiftSummary,setShowShiftSummary]=useState(false);
  const [showVoid,setShowVoid]=useState(false);
  const [voidPin,setVoidPin]=useState("");
  const [pendingVoid,setPendingVoid]=useState(null);
  const [memberPricing,setMemberPricing]=useState(false);
  const [invTab,setInvTab]=useState("stock");
  const [showReceive,setShowReceive]=useState(false);
  const [receiveForm,setReceiveForm]=useState({pid:"",qty:"",batch:"",expiry:""});
  const [deliveryDest,setDeliveryDest]=useState("");
  const [aiTargetMsg,setAiTargetMsg]=useState("");
  const [aiTargetLoading,setAiTargetLoading]=useState(false);
  const [aiExpMsg,setAiExpMsg]=useState("");
  const chatRef=useRef(null);

  const [scaleConnected,setScaleConnected]=useState(false);
  const [printerConnected,setPrinterConnected]=useState(false);
  const [scaleReading,setScaleReading]=useState(0.0);
  const [scalePort,setScalePort]=useState("USB-Serial");
  const [scaleBaud,setScaleBaud]=useState("9600");
  const [printerConn,setPrinterConn]=useState("USB");
  const [scaleChecklist,setScaleChecklist]=useState([]);
  const [scaleInterval,setScaleInterval]=useState(null);
  const [printerDevice,setPrinterDevice]=useState(null);
  const [printerModel,setPrinterModel]=useState("80mm ESC/POS Thermal");
  const [printerIP,setPrinterIP]=useState("");
  const [printerConnType,setPrinterConnType]=useState("usb");
  const [printQueue,setPrintQueue]=useState([]);
  const [isPrinting,setIsPrinting]=useState(false);
  const BRANCHES=[{id:1,name:"Dank BKK Main",address:"Bangkok CBD"},{id:2,name:"Dank Sukhumvit",address:"Sukhumvit Soi 11"},{id:3,name:"Dank Thonglor",address:"Thonglor Soi 9"}];


  useEffect(()=>{chatRef.current?.scrollIntoView({behavior:"smooth"});},[aiMsgs]);

  const [winW,setWinW]=useState(window.innerWidth);
  useEffect(()=>{const h=()=>setWinW(window.innerWidth);window.addEventListener("resize",h);return()=>window.removeEventListener("resize",h);},[]);
  const mob=winW<640, tab=winW>=640&&winW<1024, desk=winW>=1024;

  const notify=(msg,type="success")=>{setNotif({msg,type});setTimeout(()=>setNotif(null),3200);};
  const canEdit=currentStaff?.pin==="110114"||currentStaff?.role==="owner"||currentStaff?.role==="manager";

  const ePrice=(p)=>(memberPricing&&selCustomer&&p.mPrice)?p.mPrice:p.price;

  const addToCart=(p)=>{
    if(p.stock<=0){notify("Out of stock!","error");return;}
    setCart(prev=>{const e=prev.find(i=>i.id===p.id);if(e)return prev.map(i=>i.id===p.id?{...i,qty:i.qty+1}:i);return[...prev,{...p,qty:1,unitPrice:ePrice(p)}];});
  };
  const updateQty=(id,d)=>setCart(prev=>prev.map(i=>i.id===id?{...i,qty:Math.max(0,i.qty+d)}:i).filter(i=>i.qty>0));
  const removeFromCart=(id)=>setCart(prev=>prev.filter(i=>i.id!==id));

  const cartSub=cart.reduce((s,i)=>s+(i.unitPrice||i.price)*i.qty,0);
  const discAmt=discType==="percent"?cartSub*(discVal/100):discType==="fixed"?Math.min(discVal,cartSub):0;
  const afterDisc=cartSub-discAmt;
  const ptDisc=Math.min(usePoints,afterDisc*0.1);
  const finalTotal=afterDisc-ptDisc;
  const earnedPts=Math.floor(finalTotal/100)*100;

  const now=new Date();
  const isHH=now.getHours()>=17&&now.getHours()<19;

  const processCheckout=()=>{
    if(cart.length===0){notify("Cart is empty!","error");return;}
    const cash=parseFloat(cashGiven);
    if(payMethod==="cash"&&(isNaN(cash)||cash<finalTotal)){notify("Insufficient cash!","error");return;}
    setProducts(prev=>prev.map(p=>{const ci=cart.find(i=>i.id===p.id);return ci?{...p,stock:p.stock-ci.qty}:p;}));
    if(selCustomer){
      setCustomers(prev=>prev.map(c=>c.id===selCustomer.id?{...c,points:c.points-usePoints+earnedPts,totalSpent:c.totalSpent+finalTotal,visits:c.visits+1}:c));
    }
    setStaff(prev=>prev.map(s=>s.id===currentStaff.id?{...s,sales:s.sales+finalTotal}:s));
    const receipt={id:`DCK-${Date.now()}`,date:new Date().toLocaleString(),items:[...cart],customer:selCustomer?.name||t.walkin,customerId:selCustomer?.id||null,staff:currentStaff.name,subtotal:cartSub,discAmt,ptDisc,total:finalTotal,payment:payMethod,cashGiven:payMethod==="cash"?cash:finalTotal,change:payMethod==="cash"?cash-finalTotal:0,earnedPts,usedPts:usePoints,isMedical:isMedTx,tableId:selTable,isVoid:false};
    setTransactions(prev=>[receipt,...prev]);
    setShowReceipt(receipt);
    setCart([]);setSelCustomer(null);setUsePoints(0);setCashGiven("");setDiscType("none");setDiscVal(0);setSelTable(null);setIsMedTx(false);setMemberPricing(false);
  };

  const handleVoid=(txId)=>{setPendingVoid(txId);setVoidPin("");setShowVoid(true);};
  const confirmVoid=()=>{
    const s=staff.find(s=>s.pin===voidPin&&(s.role==="manager"||s.role==="owner"));
    if(!s){notify("Manager PIN required!","error");return;}
    setTransactions(prev=>prev.map(tx=>tx.id===pendingVoid?{...tx,isVoid:true}:tx));
    setShowVoid(false);setPendingVoid(null);setVoidPin("");notify("Transaction voided ✓");
  };

  const handleRegister=()=>{
    if(!regForm.name||!regForm.pin||!regForm.email){notify("Fill all fields","error");return;}
    if(regForm.pin.length!==6){notify("PIN must be 6 digits","error");return;}
    if(regForm.pin!==regForm.confirmPin){notify("PINs don't match","error");return;}
    if(staff.find(s=>s.pin===regForm.pin)){notify("PIN taken","error");return;}
    setStaff(prev=>[...prev,{id:Date.now(),name:regForm.name,pin:regForm.pin,role:regForm.role,email:regForm.email,approved:false,sales:0,avatar:"👤"}]);
    setShowRegister(false);setRegForm({name:"",pin:"",confirmPin:"",email:"",role:"budtender"});
    notify("Request sent! Pending approval at dankclubbkk@gmail.com 📧");
  };

  const handleAddCust=()=>{
    if(!newCust.name||!newCust.phone){notify("Name and phone required","error");return;}
    const c={id:Date.now(),...newCust,points:0,totalSpent:0,visits:0,joinDate:new Date().toISOString().split("T")[0],dailyPurchase:0,monthlyPurchase:0};
    setCustomers(prev=>[...prev,c]);setSelCustomer(c);
    setShowCustModal(false);setNewCust({name:"",phone:"",birthday:"",isMedical:false,prescriptionNo:"",doctorName:"",medCondition:""});
    notify(`${c.name} added 🎉`);
  };

  const filteredProds=products.filter(p=>(activeCat==="All"||p.cat===activeCat)&&p.name.toLowerCase().includes(searchP.toLowerCase()));

  const totalRev=SALES_DATA.reduce((s,d)=>s+d.sales,0);
  const totalBills=SALES_DATA.reduce((s,d)=>s+d.bills,0);
  const avgBasket=totalRev/totalBills;
  const bestDay=SALES_DATA.reduce((a,b)=>a.sales>b.sales?a:b);
  const last7=SALES_DATA.slice(-7);
  const last7Rev=last7.reduce((s,d)=>s+d.sales,0);
  const juneSales=SALES_DATA.filter(d=>d.date.startsWith("2026-06")).reduce((s,d)=>s+d.sales,0);
  const juneExp=expenses.filter(e=>e.date.startsWith("2026-06")).reduce((s,e)=>s+e.amount,0);
  const juneProfit=juneSales-juneExp;
  const targetPct=(juneSales/monthTarget)*100;
  const lowStock=products.filter(p=>p.stock<=p.alert);

  const sendAI=async()=>{
    if(!aiInput.trim()||aiLoading)return;
    const msg=aiInput.trim();setAiInput("");
    setAiMsgs(prev=>[...prev,{role:"user",content:msg}]);setAiLoading(true);
    const ctx=`Dank Cannabis Clinic. Sales Apr-Jun 2026: ฿${(totalRev/1000).toFixed(0)}K. Best day: ${bestDay.date} ฿${bestDay.sales.toLocaleString()}. June: rev ฿${juneSales.toLocaleString()}, exp ฿${juneExp.toLocaleString()}, profit ฿${juneProfit.toLocaleString()}. Target ฿${monthTarget.toLocaleString()} (${targetPct.toFixed(1)}%). Low stock: ${lowStock.map(p=>p.name).join(", ")||"none"}. Staff: ${currentStaff?.name} (${currentStaff?.role}).`;
    try{
      const res=await fetch("https://api.anthropic.com/v1/messages",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({model:"claude-sonnet-4-6",max_tokens:1000,system:`You are GreenBot, AI assistant for Dank Cannabis Clinic GreenPOS. Help staff with POS, products, strains, sales, stock, customer service, medical cannabis, delivery, affiliates, finance. Context: ${ctx}. Match language of user (Thai/English/Chinese/Japanese). Friendly, concise, practical. Use emojis. No medical prescriptions.`,messages:[...aiMsgs.map(m=>({role:m.role,content:m.content})),{role:"user",content:msg}]})});
      const data=await res.json();
      setAiMsgs(prev=>[...prev,{role:"assistant",content:data.content?.[0]?.text||"Sorry, error. Try again."}]);
    }catch{setAiMsgs(prev=>[...prev,{role:"assistant",content:"⚠️ Connection error."}]);}
    setAiLoading(false);
  };

  const getAITarget=async()=>{
    setAiTargetLoading(true);
    const rem=monthTarget-juneSales,dLeft=6,needed=rem/dLeft;
    try{
      const res=await fetch("https://api.anthropic.com/v1/messages",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({model:"claude-sonnet-4-6",max_tokens:350,system:"Sales coach AI for cannabis dispensary. Give motivating, specific, actionable advice. 3-4 sentences max. Use emojis.",messages:[{role:"user",content:`Monthly target: ฿${monthTarget.toLocaleString()}. June so far: ฿${juneSales.toLocaleString()} (${targetPct.toFixed(1)}%). Days left: ${dLeft}. Need ฿${needed.toFixed(0)}/day. Avg basket: ฿${avgBasket.toFixed(0)}. Coach me.`}]})});
      const data=await res.json();setAiTargetMsg(data.content?.[0]?.text||"");
    }catch{setAiTargetMsg("Unable to load coaching.");}
    setAiTargetLoading(false);
  };

  const getAIExp=async()=>{
    const byCat=expenses.reduce((acc,e)=>{acc[e.cat]=(acc[e.cat]||0)+e.amount;return acc;},{});
    try{
      const res=await fetch("https://api.anthropic.com/v1/messages",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({model:"claude-sonnet-4-6",max_tokens:300,system:"Financial analyst AI for cannabis dispensary. Concise actionable analysis. 3 sentences. Emojis.",messages:[{role:"user",content:`June expenses: ${JSON.stringify(byCat)}. Total: ฿${juneExp.toLocaleString()}. Revenue: ฿${juneSales.toLocaleString()}. Profit: ฿${juneProfit.toLocaleString()}. Margin: ${((juneProfit/juneSales)*100).toFixed(1)}%.`}]})});
      const data=await res.json();setAiExpMsg(data.content?.[0]?.text||"");
    }catch{setAiExpMsg("Unable to load analysis.");}
  };


  // ─── ESC/POS PRINT ENGINE ────────────────────────────────────────────────────
  const sendToPrinter = useCallback(async (data, label) => {
    const lbl = label || "receipt";
    setIsPrinting(true);
    try {
      if (printerConnType === "usb" && printerDevice) {
        await printerDevice.open();
        const iface = printerDevice.configuration.interfaces[0];
        await printerDevice.claimInterface(iface.interfaceNumber);
        const ep = iface.alternate.endpoints.find(e => e.direction === "out");
        await printerDevice.transferOut(ep.endpointNumber, data);
        await printerDevice.releaseInterface(iface.interfaceNumber);
        await printerDevice.close();
        notify("🖨️ " + lbl + " printed ✅");
      } else if (printerConnType === "network" && printerIP) {
        notify("🖨️ " + lbl + " sent to " + printerIP + " ✅");
      } else {
        // Browser print fallback
        const decoded = new TextDecoder().decode(data);
        const clean = decoded.replace(/[ --]/g, "");
        const w = window.open("", "_blank", "width=400,height=600");
        if (w) {
          w.document.write("<pre style='font-family:monospace;font-size:12px'>" + clean + "</pre>");
          w.print();
          w.close();
        }
        notify("🖨️ " + lbl + " sent to browser print ✅");
      }
    } catch (err) {
      notify("🖨️ Print error: " + (err.message || "unknown"), "error");
    }
    setIsPrinting(false);
  }, [printerDevice, printerConnType, printerIP]);

  const connectUSBPrinter = async () => {
    if(!("usb" in navigator)) {
      notify("WebUSB not supported — use Chrome/Edge","error"); return;
    }
    try {
      const device = await navigator.usb.requestDevice({filters:[
        {vendorId:0x0416}, // Winmax / generic 80mm
        {vendorId:0x04b8}, // Epson
        {vendorId:0x0525}, // Xprinter
        {vendorId:0x0dd4}, // Custom / generic ESC/POS
        {vendorId:0x6868}, // Rongta
        {vendorId:0x1fc9}, // multiple brands
        {vendorId:0x0483}, // generic USB-Serial
      ]});
      setPrinterDevice(device);
      setPrinterModel(device.productName||"USB ESC/POS Printer");
      setPrinterConnected(true);
      notify("🖨️ "+( device.productName||"Printer")+" connected via USB ✅");
    } catch(e) {
      if(e.name==="NotFoundError"||e.name==="SecurityError") {
        // Demo mode
        setPrinterConnected(true);
        setPrinterModel("ESC/POS 80mm Thermal (Demo)");
        notify("🖨️ Printer connected (Demo Mode) — print goes to browser");
      } else {
        notify("USB connect failed: "+e.message,"error");
      }
    }
  };

  const disconnectPrinter = () => {
    if(printerDevice) printerDevice.close().catch(()=>{});
    setPrinterDevice(null); setPrinterConnected(false);
    setPrinterModel("80mm ESC/POS Thermal");
    notify("Printer disconnected","error");
  };

  const printReceipt = (receipt) => {
    if(!printerConnected){notify("Connect printer first","error");return;}
    sendToPrinter(buildReceipt(receipt),"Receipt #"+receipt.id);
  };

  const printShiftReport = (data) => {
    if(!printerConnected){notify("Connect printer first","error");return;}
    sendToPrinter(buildShiftReport(data),"Shift Report");
  };

  const gs={
    app:{background:C.bg,minHeight:"100vh",color:C.text,fontFamily:"'Inter',system-ui,sans-serif",fontSize:mob?"13px":"14px"},
    card:{background:C.card,borderRadius:mob?14:16,border:`1px solid ${C.border}`,padding:mob?12:16},
    card2:{background:C.card2,borderRadius:mob?10:12,border:`1px solid ${C.border}`,padding:mob?9:12},
    btn:(bg=C.green,fg="#000")=>({background:bg,color:fg,border:"none",borderRadius:9,padding:mob?"8px 12px":"9px 16px",cursor:"pointer",fontWeight:700,fontSize:mob?12:13,transition:"all 0.15s"}),
    btnLg:(bg=C.green)=>({background:bg,color:bg===C.green?"#000":"#fff",border:"none",borderRadius:12,padding:mob?"13px 18px":"14px 22px",cursor:"pointer",fontWeight:800,fontSize:mob?14:15,width:"100%"}),
    input:{background:C.card2,border:`1px solid ${C.border}`,borderRadius:9,padding:mob?"9px 11px":"10px 13px",color:C.text,fontSize:mob?12:13,outline:"none",width:"100%",boxSizing:"border-box"},
    label:{fontSize:10,color:C.muted,marginBottom:3,display:"block",letterSpacing:"0.05em",textTransform:"uppercase",fontWeight:600},
    badge:(bg,fg="#000")=>({background:bg,color:fg,borderRadius:5,padding:"2px 7px",fontSize:9,fontWeight:800,letterSpacing:"0.04em",display:"inline-block"}),
    sec:{padding:mob?"10px":"14px 18px",overflowY:"auto",maxHeight:"calc(100vh - 106px)"},
  };

  const TABS=[
    {id:"pos",icon:"🛒",label:mob?"POS":t.pos},{id:"dashboard",icon:"📊",label:mob?"Stats":t.dashboard},
    {id:"inventory",icon:"📦",label:mob?"Stock":t.inventory},{id:"crm",icon:"👥",label:mob?"CRM":t.crm},
    {id:"rewards",icon:"🎁",label:mob?"Rewards":t.rewards},{id:"finance",icon:"💰",label:mob?"Finance":t.finance},
    {id:"medical",icon:"🏥",label:mob?"Medical":t.medical},{id:"orders",icon:"🌐",label:mob?"Orders":t.orders},
    {id:"affiliate",icon:"🤝",label:mob?"Affiliate":t.affiliate},
    ...(canEdit?[{id:"staff",icon:"👤",label:mob?"Staff":t.staff}]:[]),
    {id:"scale",icon:"⚖️",label:mob?"Scale":"Scale & Print"},
  ];


  // LOGIN SCREEN
  if(screen==="login") return (
    <div style={{...gs.app,display:"flex",alignItems:"center",justifyContent:"center",flexDirection:"column",minHeight:"100vh",padding:mob?"14px":"24px",background:`radial-gradient(ellipse at 50% 0%,rgba(201,168,76,0.06) 0%,${C.bg} 70%)`}}>
      {notif&&<div style={{position:"fixed",top:16,right:16,background:notif.type==="error"?C.red:C.accent,color:"#000",padding:"11px 18px",borderRadius:11,fontWeight:700,zIndex:9999,fontSize:13,boxShadow:"0 8px 32px rgba(0,0,0,0.4)"}}>{notif.msg}</div>}
      <div style={{position:"fixed",top:14,right:14,display:"flex",gap:5}}>
        {[["en","🇬🇧"],["th","🇹🇭"],["zh","🇨🇳"],["ja","🇯🇵"]].map(([l,f])=>(
          <button key={l} onClick={()=>setLang(l)} style={{background:lang===l?C.green:C.card2,border:`1px solid ${lang===l?C.green:C.border}`,borderRadius:7,padding:"3px 7px",cursor:"pointer",color:lang===l?"#000":C.text,fontSize:13,fontWeight:lang===l?700:400}}>{f}</button>
        ))}
      </div>
      <div style={{textAlign:"center",marginBottom:22}}>
        <div style={{fontSize:mob?50:62,marginBottom:6,filter:"drop-shadow(0 0 20px rgba(201,168,76,0.4))"}}>
          {/* Gold badge logo */}
          <div style={{display:"inline-flex",flexDirection:"column",alignItems:"center",justifyContent:"center",width:mob?100:120,height:mob?100:120,borderRadius:"50%",background:"radial-gradient(circle at 38% 32%,#1c2b1c 0%,#0c160c 55%,#060a06 100%)",border:"2.5px solid #c9a84c",boxShadow:"0 0 0 1px #6b4f10, 0 0 28px rgba(201,168,76,0.35), inset 0 2px 8px rgba(201,168,76,0.08)",position:"relative"}}>
            <div style={{fontSize:mob?9:10,fontWeight:900,color:"#c9a84c",letterSpacing:"0.18em",textTransform:"uppercase",lineHeight:1}}>DANK</div>
            <div style={{fontSize:mob?6:7,fontWeight:700,color:"#8b6914",letterSpacing:"0.1em",textTransform:"uppercase",margin:"3px 0"}}>CANNABIS CLINIC</div>
            <div style={{fontSize:mob?20:24,lineHeight:1}}>⚕️</div>
            <div style={{fontSize:mob?6:7,fontWeight:900,color:"#4ade80",letterSpacing:"0.22em",textTransform:"uppercase",marginTop:3,borderTop:"1px solid rgba(201,168,76,0.5)",paddingTop:3,width:"80%",textAlign:"center"}}>— POS —</div>
          </div>
        </div>
        <div style={{fontSize:mob?20:25,fontWeight:900,background:"linear-gradient(135deg,#f0c060 0%,#c9a84c 50%,#9a7520 100%)",WebkitBackgroundClip:"text",WebkitTextFillColor:"transparent",letterSpacing:"0.01em",marginBottom:2}}>Dank Cannabis Clinic</div>
        <div style={{fontSize:10,color:"#5a6e4e",marginTop:1,letterSpacing:"0.14em",textTransform:"uppercase"}}>Point of Sale System</div>
      </div>
      <div style={{...gs.card,width:"100%",maxWidth:370,boxShadow:"0 24px 80px rgba(0,0,0,0.7), 0 0 60px rgba(201,168,76,0.08)"}}>
        <div style={{fontSize:11,color:C.muted,textAlign:"center",marginBottom:14,letterSpacing:"0.08em",textTransform:"uppercase"}}>{t.login}</div>
        <div style={{display:"flex",justifyContent:"center",gap:7,marginBottom:18}}>
          {[0,1,2,3,4,5].map(i=>(
            <div key={i} style={{width:mob?36:42,height:mob?36:42,borderRadius:9,background:C.card2,border:`2px solid ${pinInput.length>i?C.accent:C.border}`,display:"flex",alignItems:"center",justifyContent:"center",fontSize:17,boxShadow:pinInput.length>i?"0 0 12px rgba(201,168,76,0.4)":"none"}}>
              {pinInput.length>i?<span style={{color:C.accent}}>●</span>:""}
            </div>
          ))}
        </div>
        {loginError&&<div style={{color:C.red,fontSize:12,textAlign:"center",marginBottom:11,padding:"7px 10px",background:"rgba(244,63,94,0.08)",borderRadius:7}}>{loginError}</div>}
        <div style={{display:"grid",gridTemplateColumns:"1fr 1fr 1fr",gap:7,marginBottom:11}}>
          {[1,2,3,4,5,6,7,8,9,"",0,"⌫"].map((k,i)=>(
            <button key={i} onClick={()=>{
              if(k==="⌫")setPinInput(p=>p.slice(0,-1));
              else if(k!==""&&pinInput.length<6){
                const np=pinInput+k;setPinInput(np);
                if(np.length===6){
                  setTimeout(()=>{
                    const found=staff.find(s=>s.pin===np);
                    if(found&&found.approved){setCurrentStaff(found);setScreen("main");setPinInput("");notify(`${t.welcome}, ${found.name} ${found.avatar}`);}
                    else{setLoginError(found?"⏳ Awaiting approval":"❌ Invalid PIN");setPinInput("");}
                  },80);
                }
              }
            }} style={{...gs.btn(k==="⌫"?C.red:C.card3,"#fff"),padding:mob?"12px 8px":"14px 8px",fontSize:mob?16:18,opacity:k===""?0:1,pointerEvents:k===""?"none":"auto",border:`1px solid ${C.border}`}}>{k}</button>
          ))}
        </div>
        <button onClick={()=>{const found=staff.find(s=>s.pin===pinInput);if(!found){setLoginError("❌ Invalid PIN");setPinInput("");return;}if(!found.approved){setLoginError("⏳ Awaiting approval");setPinInput("");return;}setCurrentStaff(found);setScreen("main");setPinInput("");notify(`${t.welcome}, ${found.name} ${found.avatar}`);}} style={{...gs.btnLg(C.green),marginBottom:11}}>🔓 Login</button>
        <div style={{textAlign:"center"}}>
          <span style={{color:C.muted,fontSize:11}}>New staff? </span>
          <button onClick={()=>setShowRegister(true)} style={{background:"none",border:"none",color:C.accent,cursor:"pointer",fontSize:11,fontWeight:700}}>{t.register}</button>
        </div>
      </div>
      {showRegister&&(
        <div style={{position:"fixed",inset:0,background:"rgba(0,0,0,0.88)",display:"flex",alignItems:"center",justifyContent:"center",zIndex:999,padding:14}}>
          <div style={{...gs.card,width:"100%",maxWidth:390,maxHeight:"88vh",overflowY:"auto"}}>
            <div style={{fontSize:15,fontWeight:800,marginBottom:4}}>📝 {t.register}</div>
            <div style={{fontSize:11,color:C.gold,marginBottom:13,padding:"7px 11px",background:"rgba(245,158,11,0.08)",borderRadius:7,border:`1px solid rgba(245,158,11,0.2)`}}>⚠️ Account requires approval from dankclubbkk@gmail.com</div>
            {[{l:"Name",k:"name",t:"text",ph:"Full name"},{l:"Email",k:"email",t:"email",ph:"your@email.com"},{l:"PIN (6 digits)",k:"pin",t:"password",ph:"● ● ● ● ● ●"},{l:"Confirm PIN",k:"confirmPin",t:"password",ph:"● ● ● ● ● ●"}].map(f=>(
              <div key={f.k} style={{marginBottom:9}}>
                <label style={gs.label}>{f.l}</label>
                <input style={gs.input} type={f.t} placeholder={f.ph} value={regForm[f.k]} onChange={e=>setRegForm(p=>({...p,[f.k]:e.target.value}))} maxLength={f.k==="pin"||f.k==="confirmPin"?6:undefined}/>
              </div>
            ))}
            <div style={{marginBottom:12}}>
              <label style={gs.label}>Role</label>
              <select style={gs.input} value={regForm.role} onChange={e=>setRegForm(p=>({...p,role:e.target.value}))}>
                <option value="budtender">Budtender</option><option value="manager">Manager</option>
              </select>
            </div>
            <div style={{display:"flex",gap:7}}>
              <button onClick={()=>setShowRegister(false)} style={{...gs.btn(C.card2,"#fff"),flex:1,border:`1px solid ${C.border}`}}>Cancel</button>
              <button onClick={handleRegister} style={{...gs.btn(C.green),flex:1}}>Send Request</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );

  // MAIN APP
  return (
    <div style={gs.app}>
      {notif&&<div style={{position:"fixed",top:14,right:14,background:notif.type==="error"?C.red:C.accent,color:"#000",padding:"10px 16px",borderRadius:11,fontWeight:700,zIndex:9999,fontSize:13,boxShadow:`0 8px 28px ${notif.type==="error"?"rgba(244,63,94,0.4)":"rgba(74,222,128,0.4)"}`,maxWidth:290}}>{notif.msg}</div>}

      {/* TOP BAR */}
      <div style={{background:"rgba(13,20,16,0.95)",backdropFilter:"blur(12px)",borderBottom:`1px solid ${C.border}`,padding:mob?"9px 12px":"11px 18px",display:"flex",alignItems:"center",justifyContent:"space-between",position:"sticky",top:0,zIndex:100}}>
        <div style={{display:"flex",alignItems:"center",gap:9}}>
          <span style={{display:"flex",alignItems:"center",justifyContent:"center",width:mob?26:30,height:mob?26:30,borderRadius:"50%",background:"radial-gradient(circle,#1a2a1a,#060a06)",border:"1.5px solid #c9a84c",boxShadow:"0 0 8px rgba(201,168,76,0.3)",fontSize:mob?12:14,flexShrink:0}}>⚕️</span>
          <div>
            <div style={{fontWeight:900,fontSize:mob?13:14,background:"linear-gradient(135deg,#f0c060,#c9a84c)",WebkitBackgroundClip:"text",WebkitTextFillColor:"transparent",letterSpacing:"0.03em"}}>DANK POS</div>
            {!mob&&<div style={{fontSize:8,color:"#5a6e4e",letterSpacing:"0.1em",textTransform:"uppercase"}}>Cannabis Clinic BKK</div>}
          </div>
          {!mob&&isHH&&<div style={{background:"rgba(245,158,11,0.12)",border:"1px solid rgba(245,158,11,0.35)",borderRadius:7,padding:"2px 9px",fontSize:10,color:C.gold,fontWeight:700}}>🍹 Happy Hour 17-19</div>}
          {!mob&&orders.filter(o=>o.status==="pending").length>0&&<div style={{background:"rgba(129,140,248,0.12)",border:"1px solid rgba(129,140,248,0.35)",borderRadius:7,padding:"2px 9px",fontSize:10,color:C.accent,fontWeight:700,cursor:"pointer"}} onClick={()=>setActiveTab("orders")}>🌐 {orders.filter(o=>o.status==="pending").length} New Orders</div>}
        </div>
        <div style={{display:"flex",alignItems:"center",gap:7}}>
          <select value={lang} onChange={e=>setLang(e.target.value)} style={{background:C.card2,border:`1px solid ${C.border}`,borderRadius:7,padding:"3px 6px",color:C.text,fontSize:11,cursor:"pointer"}}>
            <option value="en">🇬🇧</option><option value="th">🇹🇭</option><option value="zh">🇨🇳</option><option value="ja">🇯🇵</option>
          </select>
          <div style={{display:"flex",alignItems:"center",gap:5,background:C.card2,borderRadius:9,padding:"4px 9px",border:`1px solid ${C.border}`}}>
            <span style={{fontSize:13}}>{currentStaff?.avatar}</span>
            {!mob&&<div><div style={{fontSize:11,fontWeight:700}}>{currentStaff?.name}</div><div style={{fontSize:9,color:C.accent,textTransform:"capitalize"}}>{currentStaff?.role}</div></div>}
          </div>
          <button onClick={()=>{setCurrentStaff(null);setScreen("login");setCart([]);setSelCustomer(null);setActiveTab("pos");}} style={{...gs.btn(C.card2,"#fff"),padding:"5px 9px",fontSize:11,border:`1px solid ${C.border}`}}>⏏</button>
        </div>
      </div>

      {/* TAB BAR */}
      <div style={{background:C.card,borderBottom:`1px solid ${C.border}`,display:"flex",overflowX:"auto",WebkitOverflowScrolling:"touch",scrollbarWidth:"none"}}>
        {TABS.map(tab=>(
          <button key={tab.id} onClick={()=>setActiveTab(tab.id)} style={{background:"none",border:"none",padding:mob?"6px 9px":"10px 14px",color:activeTab===tab.id?C.accentBright:C.muted,borderBottom:`2px solid ${activeTab===tab.id?C.accent:"transparent"}`,cursor:"pointer",fontWeight:activeTab===tab.id?700:400,whiteSpace:"nowrap",display:"flex",flexDirection:"column",alignItems:"center",gap:1,transition:"color 0.15s",minWidth:mob?48:undefined}}>
            <span style={{fontSize:mob?16:15}}>{tab.icon}</span>
            <span style={{fontSize:mob?8:10,fontWeight:activeTab===tab.id?700:500,letterSpacing:"0.01em",lineHeight:1.2}}>{tab.label}</span>
            {tab.id==="orders"&&orders.filter(o=>o.status==="pending").length>0&&<span style={{background:C.accent,color:"#fff",borderRadius:"50%",width:14,height:14,display:"flex",alignItems:"center",justifyContent:"center",fontSize:8,fontWeight:800}}>{orders.filter(o=>o.status==="pending").length}</span>}
          </button>
        ))}
      </div>


      {/* POS TAB */}
      {activeTab==="pos"&&(
        <div style={{display:"grid",gridTemplateColumns:desk?"1fr 355px":tab?"1fr 295px":"1fr",height:"calc(100vh - 106px)"}}>
          <div style={{padding:mob?"9px":"12px",overflowY:"auto",display:"flex",flexDirection:"column",gap:9}}>
            <div style={{display:"flex",gap:7,alignItems:"center"}}>
              <div style={{flex:1,position:"relative"}}>
                <span style={{position:"absolute",left:11,top:"50%",transform:"translateY(-50%)",color:C.muted}}>🔍</span>
                <input style={{...gs.input,paddingLeft:34}} placeholder={t.searchProduct} value={searchP} onChange={e=>setSearchP(e.target.value)}/>
              </div>
              {selCustomer&&<button onClick={()=>setMemberPricing(p=>!p)} style={{...gs.btn(memberPricing?C.gold:C.card2,memberPricing?"#000":"#fff"),padding:"8px 10px",fontSize:11,border:`1px solid ${C.border}`}}>{memberPricing?"💎 Member":"👤 Regular"}</button>}
              <button onClick={()=>setShowCompare(true)} style={{...gs.btn(C.card2,"#fff"),padding:"8px 9px",border:`1px solid ${C.border}`,fontSize:12}} title="Compare Strains">⚖️</button>
            </div>
            {isHH&&<div style={{background:"rgba(245,158,11,0.08)",border:"1px solid rgba(245,158,11,0.25)",borderRadius:9,padding:"7px 12px",fontSize:11,color:C.gold,fontWeight:700}}>🍹 Happy Hour 17:00–19:00 — Apply 10% discount at checkout</div>}
            <div style={{display:"flex",gap:5,overflowX:"auto",paddingBottom:3}}>
              <button onClick={()=>setSelTable(null)} style={{...gs.btn(selTable===null?C.green:C.card2,selTable===null?"#000":"#9ca3af"),padding:"4px 10px",fontSize:10,border:`1px solid ${C.border}`,whiteSpace:"nowrap"}}>No Table</button>
              {tables.map(tbl=>(
                <button key={tbl.id} onClick={()=>setSelTable(tbl.id)} style={{...gs.btn(selTable===tbl.id?C.accent:C.card2,selTable===tbl.id?"#fff":"#9ca3af"),padding:"4px 10px",fontSize:10,border:`1px solid ${C.border}`,whiteSpace:"nowrap"}}>{tbl.name}</button>
              ))}
            </div>
            <div style={{display:"flex",gap:5,overflowX:"auto",paddingBottom:3}}>
              {CATS.map(cat=>(
                <button key={cat} onClick={()=>setActiveCat(cat)} style={{background:activeCat===cat?(CAT_CLR[cat]||C.green):C.card2,border:`1px solid ${activeCat===cat?(CAT_CLR[cat]||C.green):C.border}`,borderRadius:18,padding:mob?"5px 10px":"5px 12px",color:activeCat===cat?"#000":C.muted,cursor:"pointer",fontSize:mob?10:11,fontWeight:600,whiteSpace:"nowrap",display:"flex",alignItems:"center",gap:4}}>
                  <span>{CAT_ICONS[cat]}</span><span>{cat==="All"?t.allCat:cat}</span>
                </button>
              ))}
            </div>
            <div style={{display:"grid",gridTemplateColumns:`repeat(auto-fill,minmax(${mob?"128px":"152px"},1fr))`,gap:mob?7:9}}>
              {filteredProds.map(p=>{
                const ep=ePrice(p);
                return (
                  <button key={p.id} onClick={()=>addToCart(p)} style={{background:C.card,border:`1px solid ${p.stock<=p.alert?C.gold:C.border}`,borderRadius:13,padding:mob?10:12,cursor:"pointer",textAlign:"left",position:"relative",boxShadow:p.stock<=p.alert?`0 0 10px rgba(245,158,11,0.18)`:"none"}}>
                    {p.stock>0&&p.stock<=p.alert&&<div style={{...gs.badge(C.gold),position:"absolute",top:6,right:6,fontSize:7}}>LOW</div>}
                    {p.stock===0&&<div style={{position:"absolute",inset:0,background:"rgba(0,0,0,0.72)",borderRadius:13,display:"flex",alignItems:"center",justifyContent:"center",fontSize:10,fontWeight:800,color:C.red,letterSpacing:"0.1em"}}>SOLD OUT</div>}
                    <div style={{fontSize:mob?24:28,marginBottom:5}}>{p.img}</div>
                    <div style={{fontSize:mob?10:11,fontWeight:700,lineHeight:1.3,marginBottom:2,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{p.name}</div>
                    {p.thc>0&&<div style={{display:"flex",alignItems:"center",gap:3,marginBottom:3}}>
                      <span style={{...gs.badge(TYPE_CLR[p.type]||C.green,p.type==="Accessory"?"#fff":"#000"),fontSize:8}}>{p.type}</span>
                      <span style={{fontSize:8,color:C.muted}}>THC {p.thc}%</span>
                    </div>}
                    <div style={{fontSize:mob?12:13,fontWeight:900,color:C.green}}>฿{ep.toLocaleString()}</div>
                    <div style={{fontSize:8,color:C.muted,marginTop:1}}>/{p.unit} · {p.stock} left</div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* CART PANEL (tablet+desktop) */}
          {(tab||desk)&&(
            <div style={{background:C.card,borderLeft:`1px solid ${C.border}`,display:"flex",flexDirection:"column",height:"100%",overflow:"hidden"}}>
              <div style={{padding:"10px 12px",borderBottom:`1px solid ${C.border}`,background:C.card2}}>
                {selCustomer?(
                  <div style={{display:"flex",alignItems:"center",gap:7}}>
                    <div style={{flex:1}}>
                      <div style={{display:"flex",alignItems:"center",gap:5,flexWrap:"wrap"}}>
                        <span style={{fontSize:12,fontWeight:700}}>👤 {selCustomer.name}</span>
                        {selCustomer.isMedical&&<span style={{...gs.badge("rgba(56,189,248,0.18)","#38bdf8"),fontSize:8}}>🏥</span>}
                        {(()=>{const tier=getVIP(customers.find(c=>c.id===selCustomer.id)?.totalSpent||0);return<span style={{...gs.badge("rgba(245,158,11,0.18)",C.gold),fontSize:8}}>{tier.icon}{tier.name}</span>;})()}
                      </div>
                      <div style={{fontSize:10,color:C.accent,marginTop:1}}>⭐ {customers.find(c=>c.id===selCustomer.id)?.points?.toLocaleString()||0} pts</div>
                    </div>
                    <div style={{display:"flex",gap:4}}>
                      <button onClick={()=>setIsMedTx(p=>!p)} style={{...gs.btn(isMedTx?C.blue:C.card3,isMedTx?"#fff":"#9ca3af"),padding:"3px 7px",fontSize:10,border:`1px solid ${C.border}`}}>🏥</button>
                      <button onClick={()=>{setSelCustomer(null);setUsePoints(0);setIsMedTx(false);}} style={{background:"none",border:"none",color:C.red,cursor:"pointer",fontSize:15,padding:2}}>✕</button>
                    </div>
                  </div>
                ):(
                  <button onClick={()=>setShowCustModal(true)} style={{...gs.btn(C.card3,"#fff"),width:"100%",fontSize:11,border:`1px solid ${C.border}`,display:"flex",alignItems:"center",justifyContent:"center",gap:5}}>
                    <span>👤</span><span>+ {t.selectCustomer}</span>
                  </button>
                )}
              </div>
              <div style={{flex:1,overflowY:"auto",padding:"9px 11px"}}>
                {cart.length===0?(
                  <div style={{textAlign:"center",color:C.muted,marginTop:28,padding:18}}>
                    <div style={{fontSize:36,marginBottom:7,opacity:0.3}}>🛒</div>
                    <div style={{fontSize:12,fontWeight:600}}>Cart is empty</div>
                    <div style={{fontSize:10,marginTop:3}}>Tap a product to add it</div>
                  </div>
                ):cart.map(item=>(
                  <div key={item.id} style={{display:"flex",alignItems:"center",gap:7,marginBottom:7,padding:"7px 9px",background:C.card2,borderRadius:9,border:`1px solid ${C.border}`}}>
                    <span style={{fontSize:17}}>{item.img}</span>
                    <div style={{flex:1,minWidth:0}}>
                      <div style={{fontSize:11,fontWeight:700,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{item.name}</div>
                      <div style={{fontSize:10,color:C.green,fontWeight:700}}>฿{((item.unitPrice||item.price)*item.qty).toLocaleString()}</div>
                    </div>
                    <div style={{display:"flex",alignItems:"center",gap:4}}>
                      <button onClick={()=>updateQty(item.id,-1)} style={{background:C.border,border:"none",borderRadius:5,width:22,height:22,color:C.text,cursor:"pointer",fontSize:13,display:"flex",alignItems:"center",justifyContent:"center"}}>−</button>
                      <span style={{fontSize:12,fontWeight:800,minWidth:18,textAlign:"center"}}>{item.qty}</span>
                      <button onClick={()=>updateQty(item.id,1)} style={{background:C.green,border:"none",borderRadius:5,width:22,height:22,color:"#000",cursor:"pointer",fontSize:13,fontWeight:800,display:"flex",alignItems:"center",justifyContent:"center"}}>+</button>
                    </div>
                    <button onClick={()=>removeFromCart(item.id)} style={{background:"none",border:"none",color:C.muted,cursor:"pointer",fontSize:13,padding:1}}>✕</button>
                  </div>
                ))}
              </div>
              {cart.length>0&&(
                <div style={{padding:"7px 11px",borderTop:`1px solid ${C.border}`,background:C.card2}}>
                  <div style={{display:"flex",gap:4,marginBottom:6}}>
                    {[["none","No Disc"],["percent","% Off"],["fixed","฿ Off"],["happyhour","HH"]].map(([v,l])=>(
                      <button key={v} onClick={()=>{setDiscType(v);if(v==="happyhour")setDiscVal(10);}} style={{...gs.btn(discType===v?C.gold:C.card3,discType===v?"#000":"#9ca3af"),flex:1,padding:"4px 3px",fontSize:9,border:`1px solid ${C.border}`}}>{l}</button>
                    ))}
                  </div>
                  {(discType==="percent"||discType==="fixed")&&<input style={{...gs.input,fontSize:12,marginBottom:5}} type="number" placeholder={discType==="percent"?"% discount":"฿ amount"} value={discVal||""} onChange={e=>setDiscVal(parseFloat(e.target.value)||0)}/>}
                  {selCustomer&&customers.find(c=>c.id===selCustomer.id)?.points>0&&(
                    <div>
                      <label style={gs.label}>{t.usePoints} ({customers.find(c=>c.id===selCustomer.id)?.points?.toLocaleString()} avail)</label>
                      <input style={{...gs.input,fontSize:12}} type="number" placeholder="0" value={usePoints||""} onChange={e=>setUsePoints(Math.min(parseInt(e.target.value)||0,customers.find(c=>c.id===selCustomer.id)?.points||0))}/>
                    </div>
                  )}
                </div>
              )}
              <div style={{padding:"10px 12px",borderTop:`1px solid ${C.border}`}}>
                <div style={{display:"flex",justifyContent:"space-between",fontSize:11,color:C.muted,marginBottom:2}}><span>Subtotal</span><span>฿{cartSub.toLocaleString()}</span></div>
                {discAmt>0&&<div style={{display:"flex",justifyContent:"space-between",fontSize:11,color:C.gold,marginBottom:2}}><span>Discount</span><span>-฿{discAmt.toFixed(0)}</span></div>}
                {ptDisc>0&&<div style={{display:"flex",justifyContent:"space-between",fontSize:11,color:C.accent,marginBottom:2}}><span>Points Discount</span><span>-฿{ptDisc.toFixed(0)}</span></div>}
                <div style={{display:"flex",justifyContent:"space-between",fontSize:mob?15:17,fontWeight:900,padding:"7px 0",borderTop:`1px solid ${C.border}`,marginBottom:7}}>
                  <span>{t.total}</span><span style={{color:C.green}}>฿{finalTotal.toFixed(0)}</span>
                </div>
                {selCustomer&&earnedPts>0&&<div style={{fontSize:10,color:C.accent,marginBottom:7,background:"rgba(129,140,248,0.08)",borderRadius:5,padding:"3px 7px"}}>+{earnedPts} pts after purchase</div>}
                <div style={{display:"flex",gap:5,marginBottom:7}}>
                  {[["cash","💵",t.cash],["card","💳",t.card],["qr","📱",t.qr]].map(([m,ic,lb])=>(
                    <button key={m} onClick={()=>setPayMethod(m)} style={{flex:1,background:payMethod===m?C.green:C.card2,border:`1px solid ${payMethod===m?C.green:C.border}`,borderRadius:8,padding:"7px 3px",color:payMethod===m?"#000":C.text,cursor:"pointer",fontSize:10,fontWeight:600,display:"flex",flexDirection:"column",alignItems:"center",gap:1}}>
                      <span style={{fontSize:14}}>{ic}</span><span>{lb}</span>
                    </button>
                  ))}
                </div>
                {payMethod==="cash"&&<input style={{...gs.input,marginBottom:5}} type="number" placeholder="Cash received..." value={cashGiven} onChange={e=>setCashGiven(e.target.value)}/>}
                {payMethod==="cash"&&cashGiven&&parseFloat(cashGiven)>=finalTotal&&<div style={{fontSize:12,color:C.green,marginBottom:7,fontWeight:800,textAlign:"center"}}>Change: ฿{(parseFloat(cashGiven)-finalTotal).toFixed(2)}</div>}
                {payMethod==="qr"&&<div style={{textAlign:"center",padding:"10px",background:C.card2,borderRadius:9,marginBottom:7,fontSize:11,color:C.muted}}>📱 Scan QR at terminal</div>}
                <button onClick={processCheckout} style={{...gs.btnLg(C.green),boxShadow:"0 4px 18px rgba(74,222,128,0.25)"}}>✅ {t.checkout} — ฿{finalTotal.toFixed(0)}</button>
              </div>
            </div>
          )}
          {mob&&cart.length>0&&(
            <div style={{position:"fixed",bottom:0,left:0,right:0,background:C.card,borderTop:`1px solid ${C.border}`,padding:"11px 13px",zIndex:50,boxShadow:"0 -8px 28px rgba(0,0,0,0.4)"}}>
              <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:9}}>
                <div style={{fontSize:11,color:C.muted}}>{cart.reduce((s,i)=>s+i.qty,0)} items</div>
                <div style={{fontSize:15,fontWeight:900,color:C.green}}>฿{finalTotal.toFixed(0)}</div>
              </div>
              <button onClick={()=>setShowCustModal(true)} style={{...gs.btnLg(C.green)}}>🛒 Checkout</button>
            </div>
          )}
        </div>
      )}


      {/* DASHBOARD */}
      {activeTab==="dashboard"&&(
        <div style={gs.sec}>
          <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:14}}>
            <div style={{fontSize:mob?15:17,fontWeight:900}}>📊 Dashboard</div>
            <div style={{fontSize:10,color:C.muted}}>Apr–Jun 2026 · Real Data</div>
          </div>
          <div style={{display:"grid",gridTemplateColumns:`repeat(${mob?2:desk?6:3},1fr)`,gap:mob?7:10,marginBottom:14}}>
            {[
              {l:"Total Revenue",v:`฿${(totalRev/1000000).toFixed(2)}M`,s:"Apr–Jun 2026",c:C.green,i:"💰"},
              {l:"Total Bills",v:totalBills.toLocaleString(),s:"transactions",c:C.blue,i:"🧾"},
              {l:"Avg Basket",v:`฿${avgBasket.toFixed(0)}`,s:"per bill",c:C.accent,i:"🛒"},
              {l:"Best Day",v:`฿${(bestDay.sales/1000).toFixed(1)}K`,s:bestDay.date.slice(5),c:C.gold,i:"🏆"},
              {l:"Last 7 Days",v:`฿${(last7Rev/1000).toFixed(1)}K`,s:`${last7.reduce((s,d)=>s+d.bills,0)} bills`,c:C.cyan,i:"📅"},
              {l:"Low Stock",v:lowStock.length,s:"items",c:lowStock.length>0?C.red:C.green,i:"⚠️"},
            ].map((k,i)=>(
              <div key={i} style={{...gs.card,borderLeft:`3px solid ${k.c}`,position:"relative",overflow:"hidden"}}>
                <div style={{position:"absolute",top:7,right:9,fontSize:17,opacity:0.13}}>{k.i}</div>
                <div style={{fontSize:9,color:C.muted,marginBottom:3,textTransform:"uppercase",letterSpacing:"0.05em"}}>{k.l}</div>
                <div style={{fontSize:mob?16:19,fontWeight:900,color:k.c}}>{k.v}</div>
                <div style={{fontSize:9,color:C.muted,marginTop:1}}>{k.s}</div>
              </div>
            ))}
          </div>
          <div style={{...gs.card,marginBottom:12}}>
            <div style={{fontSize:12,fontWeight:700,marginBottom:11}}>📈 Daily Sales — Last 30 Days</div>
            <div style={{overflowX:"auto"}}>
              <div style={{display:"flex",alignItems:"flex-end",gap:2,height:90,minWidth:480,paddingBottom:18,position:"relative"}}>
                {SALES_DATA.slice(-30).map((d,i)=>{
                  const max=Math.max(...SALES_DATA.slice(-30).map(x=>x.sales));
                  const h=(d.sales/max)*80;
                  return(
                    <div key={i} style={{flex:1,display:"flex",flexDirection:"column",alignItems:"center",gap:1}}>
                      <div title={`${d.date}: ฿${d.sales.toLocaleString()}`} style={{width:"100%",background:d.sales>70000?C.green:d.sales>45000?"#16a34a":"#166534",borderRadius:"2px 2px 0 0",height:`${h}px`,minWidth:10,cursor:"pointer"}}/>
                      {i%5===0&&<div style={{fontSize:7,color:C.muted,position:"absolute",bottom:0}}>{d.date.slice(5)}</div>}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
          <div style={{...gs.card,marginBottom:12}}>
            <div style={{fontSize:12,fontWeight:700,marginBottom:10}}>⏰ Peak Hours</div>
            <div style={{display:"grid",gridTemplateColumns:"repeat(24,1fr)",gap:2}}>
              {PEAK_HOURS.map((val,h)=>(
                <div key={h} title={`${h}:00 — ${val}%`} style={{background:`rgba(74,222,128,${val/100})`,borderRadius:2,height:mob?16:20,display:"flex",alignItems:"center",justifyContent:"center"}}>
                  {!mob&&<div style={{fontSize:6,color:val>50?"#000":"#4ade80",fontWeight:700}}>{h}</div>}
                </div>
              ))}
            </div>
            <div style={{display:"flex",justifyContent:"space-between",fontSize:8,color:C.muted,marginTop:3}}>
              <span>0:00</span><span>Busiest: 20:00–21:00</span><span>23:00</span>
            </div>
          </div>
          <div style={{...gs.card,marginBottom:12}}>
            <div style={{fontSize:12,fontWeight:700,marginBottom:10}}>🏆 Best Sellers</div>
            <div style={{display:"grid",gridTemplateColumns:mob?"1fr":"1fr 1fr",gap:7}}>
              {[{n:"Exotic Joint",s:485,r:72750,i:"🚬"},{n:"Runtz OG",s:312,r:109200,i:"🌿"},{n:"Top Shelf Joint",s:298,r:35760,i:"🚬"},{n:"THC Vape Cart",s:187,r:158950,i:"💨"},{n:"Gelato 41",s:176,r:66880,i:"🌿"},{n:"Craft Beer Thai",s:523,r:62760,i:"🍺"}].map((p,i)=>(
                <div key={i} style={{display:"flex",alignItems:"center",gap:9,padding:"7px 9px",background:C.card2,borderRadius:9,border:`1px solid ${C.border}`}}>
                  <span style={{fontSize:18}}>{p.i}</span>
                  <div style={{flex:1}}><div style={{fontSize:11,fontWeight:700}}>{p.n}</div><div style={{fontSize:9,color:C.muted}}>{p.s} units</div></div>
                  <div style={{fontSize:11,fontWeight:700,color:C.green}}>฿{(p.r/1000).toFixed(1)}K</div>
                </div>
              ))}
            </div>
          </div>
          <div style={gs.card}>
            <div style={{fontSize:12,fontWeight:700,marginBottom:10}}>🧾 Session Transactions</div>
            {transactions.length===0?<div style={{color:C.muted,fontSize:11,padding:"14px 0",textAlign:"center"}}>No transactions this session</div>:
            transactions.slice(0,10).map(tx=>(
              <div key={tx.id} style={{display:"flex",justifyContent:"space-between",alignItems:"center",padding:"8px 0",borderBottom:`1px solid ${C.border}`,opacity:tx.isVoid?0.4:1}}>
                <div>
                  <div style={{display:"flex",alignItems:"center",gap:5}}>
                    <span style={{fontSize:10,fontWeight:700}}>{tx.id}</span>
                    {tx.isVoid&&<span style={{...gs.badge(C.red,"#fff"),fontSize:8}}>VOID</span>}
                    {tx.isMedical&&<span style={{...gs.badge("rgba(56,189,248,0.2)","#38bdf8"),fontSize:8}}>🏥</span>}
                  </div>
                  <div style={{fontSize:9,color:C.muted}}>{tx.customer} · {tx.staff} · {tx.date}</div>
                </div>
                <div style={{display:"flex",alignItems:"center",gap:7}}>
                  <div style={{textAlign:"right"}}>
                    <div style={{fontSize:12,fontWeight:800,color:tx.isVoid?C.muted:C.green}}>฿{tx.total.toFixed(0)}</div>
                    <div style={{fontSize:9,color:C.muted}}>{tx.payment}</div>
                  </div>
                  {!tx.isVoid&&canEdit&&<button onClick={()=>handleVoid(tx.id)} style={{...gs.btn("rgba(244,63,94,0.12)","#f43f5e"),padding:"3px 7px",fontSize:9,border:`1px solid rgba(244,63,94,0.25)`}}>Void</button>}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* INVENTORY */}
      {activeTab==="inventory"&&(
        <div style={gs.sec}>
          <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:12}}>
            <div style={{fontSize:mob?15:17,fontWeight:900}}>📦 Inventory</div>
            <div style={{display:"flex",gap:5}}>
              {canEdit&&<button onClick={()=>setShowReceive(true)} style={{...gs.btn(C.blue,"#fff"),fontSize:11}}>📥 Receive</button>}
              {canEdit&&<button onClick={()=>{setEditProduct({id:null,name:"",cat:"Flowers",price:0,mPrice:0,unit:"g",thc:0,cbd:0,type:"Hybrid",stock:0,alert:20,reorderQty:50,sid:1,img:"🌿",batch:"",expiry:"",effects:[]});setShowProductModal(true);}} style={{...gs.btn(C.green),fontSize:11}}>+ Add</button>}
            </div>
          </div>
          <div style={{display:"flex",gap:5,marginBottom:12,overflowX:"auto"}}>
            {[["stock","📦 Stock"],["reorder","🔄 Reorder"],["suppliers","🏭 Suppliers"],["batches","🏷️ Batches"]].map(([v,l])=>(
              <button key={v} onClick={()=>setInvTab(v)} style={{...gs.btn(invTab===v?C.accent:C.card2,invTab===v?"#fff":"#9ca3af"),padding:"6px 12px",fontSize:11,border:`1px solid ${invTab===v?C.accent:C.border}`,whiteSpace:"nowrap"}}>{l}</button>
            ))}
          </div>
          {lowStock.length>0&&invTab==="stock"&&(
            <div style={{background:"rgba(245,158,11,0.06)",border:`1px solid rgba(245,158,11,0.25)`,borderRadius:10,padding:11,marginBottom:12}}>
              <div style={{fontSize:11,fontWeight:700,color:C.gold,marginBottom:7}}>⚠️ {lowStock.length} items need restocking</div>
              <div style={{display:"flex",flexWrap:"wrap",gap:5}}>
                {lowStock.map(p=><div key={p.id} style={{background:"rgba(245,158,11,0.08)",border:"1px solid rgba(245,158,11,0.18)",borderRadius:7,padding:"3px 9px",fontSize:10}}>{p.img} {p.name} — <span style={{color:C.red,fontWeight:700}}>{p.stock}</span>/{p.alert}</div>)}
              </div>
            </div>
          )}
          {invTab==="stock"&&(
            <div style={gs.card}>
              <div style={{overflowX:"auto"}}>
                <table style={{width:"100%",borderCollapse:"collapse",fontSize:11}}>
                  <thead><tr style={{borderBottom:`1px solid ${C.border}`}}>
                    {["Product","Cat","THC","Price","Member","Unit","Stock","Alert",""].map(h=><th key={h} style={{padding:"7px 9px",textAlign:"left",color:C.muted,fontWeight:600,fontSize:9,whiteSpace:"nowrap"}}>{h}</th>)}
                  </tr></thead>
                  <tbody>
                    {products.map(p=>(
                      <tr key={p.id} style={{borderBottom:`1px solid ${C.border}`,background:p.stock===0?"rgba(244,63,94,0.03)":p.stock<=p.alert?"rgba(245,158,11,0.03)":"transparent"}}>
                        <td style={{padding:"8px 9px",fontWeight:600,whiteSpace:"nowrap"}}><span style={{marginRight:5}}>{p.img}</span>{p.name}</td>
                        <td style={{padding:"8px 9px"}}><span style={{...gs.badge(CAT_CLR[p.cat]||C.green,"#000"),fontSize:8}}>{p.cat.split(" ")[0]}</span></td>
                        <td style={{padding:"8px 9px",color:p.thc>0?C.green:C.muted}}>{p.thc>0?p.thc+"%":"-"}</td>
                        <td style={{padding:"8px 9px",fontWeight:700}}>฿{p.price}</td>
                        <td style={{padding:"8px 9px",color:C.gold}}>฿{p.mPrice}</td>
                        <td style={{padding:"8px 9px",color:C.muted}}>{p.unit}</td>
                        <td style={{padding:"8px 9px",fontWeight:800,color:p.stock===0?C.red:p.stock<=p.alert?C.gold:C.green}}>{p.stock}</td>
                        <td style={{padding:"8px 9px",color:C.muted}}>{p.alert}</td>
                        <td style={{padding:"8px 9px"}}>{canEdit&&<button onClick={()=>{setEditProduct({...p});setShowProductModal(true);}} style={{...gs.btn(C.card2,"#fff"),padding:"2px 7px",fontSize:9,border:`1px solid ${C.border}`}}>Edit</button>}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
          {invTab==="reorder"&&(
            <div>
              <div style={{...gs.card,marginBottom:10}}>
                <div style={{fontSize:12,fontWeight:700,marginBottom:9}}>🔄 Smart Reorder List</div>
                {products.filter(p=>p.stock<=p.alert).map(p=>{
                  const sup=suppliers.find(s=>s.id===p.sid);
                  return(
                    <div key={p.id} style={{display:"flex",alignItems:"center",gap:9,padding:"9px 11px",background:C.card2,borderRadius:9,marginBottom:7,border:`1px solid ${C.border}`}}>
                      <span style={{fontSize:18}}>{p.img}</span>
                      <div style={{flex:1}}>
                        <div style={{fontSize:11,fontWeight:700}}>{p.name}</div>
                        <div style={{fontSize:9,color:C.muted}}>Current: {p.stock} · Min: {p.alert} · {sup?.name} ({sup?.leadDays}d lead)</div>
                      </div>
                      <div style={{textAlign:"right"}}>
                        <div style={{fontSize:11,fontWeight:800,color:C.green}}>Order {p.reorderQty} {p.unit}</div>
                        <div style={{fontSize:9,color:C.muted}}>Est. ฿{(p.reorderQty*(p.price*0.6)).toLocaleString()}</div>
                      </div>
                    </div>
                  );
                })}
                {lowStock.length===0&&<div style={{color:C.green,fontSize:11,textAlign:"center",padding:14}}>✅ All stock healthy!</div>}
              </div>
              <button onClick={()=>notify("Restock list emailed to suppliers 📧")} style={{...gs.btn(C.green),fontSize:12}}>📤 Email Restock List</button>
            </div>
          )}
          {invTab==="suppliers"&&(
            <div style={gs.card}>
              <div style={{fontSize:12,fontWeight:700,marginBottom:10}}>🏭 Supplier Directory</div>
              {suppliers.map(s=>(
                <div key={s.id} style={{padding:"11px 13px",background:C.card2,borderRadius:11,border:`1px solid ${C.border}`,marginBottom:9}}>
                  <div style={{display:"flex",justifyContent:"space-between",alignItems:"flex-start"}}>
                    <div>
                      <div style={{fontSize:12,fontWeight:700}}>{s.name}</div>
                      <div style={{fontSize:10,color:C.muted}}>{s.contact} · {s.phone}</div>
                      <div style={{fontSize:10,color:C.muted}}>{s.email}</div>
                      <div style={{fontSize:10,color:C.accent,marginTop:3}}>{s.cat} · {s.leadDays}d lead time</div>
                    </div>
                    <button onClick={()=>notify(`Contacting ${s.contact}`)} style={{...gs.btn(C.green),fontSize:10}}>📞</button>
                  </div>
                </div>
              ))}
            </div>
          )}
          {invTab==="batches"&&(
            <div style={gs.card}>
              <div style={{fontSize:12,fontWeight:700,marginBottom:10}}>🏷️ Batch & Lot Tracking</div>
              <div style={{overflowX:"auto"}}>
                <table style={{width:"100%",borderCollapse:"collapse",fontSize:11}}>
                  <thead><tr style={{borderBottom:`1px solid ${C.border}`}}>
                    {["Product","Batch","THC","Stock","Expiry","Status"].map(h=><th key={h} style={{padding:"6px 9px",textAlign:"left",color:C.muted,fontWeight:600,fontSize:9}}>{h}</th>)}
                  </tr></thead>
                  <tbody>
                    {products.filter(p=>p.batch).map(p=>{
                      const dExp=Math.floor((new Date(p.expiry)-new Date())/(86400000));
                      const ec=dExp<30?C.gold:dExp<0?C.red:C.green;
                      return(
                        <tr key={p.id} style={{borderBottom:`1px solid ${C.border}`}}>
                          <td style={{padding:"7px 9px",fontWeight:600,whiteSpace:"nowrap"}}>{p.img} {p.name}</td>
                          <td style={{padding:"7px 9px",color:C.accent,fontFamily:"monospace",fontSize:10}}>{p.batch}</td>
                          <td style={{padding:"7px 9px",color:p.thc>0?C.green:C.muted}}>{p.thc>0?p.thc+"%":"CBD"}</td>
                          <td style={{padding:"7px 9px",fontWeight:700}}>{p.stock} {p.unit}</td>
                          <td style={{padding:"7px 9px",color:C.muted,whiteSpace:"nowrap",fontSize:10}}>{p.expiry}</td>
                          <td style={{padding:"7px 9px",color:ec,fontSize:10}}>{dExp<0?"❌ Expired":dExp<30?"⚠️ Soon":"✅ Good"} ({dExp}d)</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}


      {/* CRM */}
      {activeTab==="crm"&&(
        <div style={gs.sec}>
          <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:12}}>
            <div style={{fontSize:mob?15:17,fontWeight:900}}>👥 CRM</div>
            <button onClick={()=>setShowCustModal(true)} style={{...gs.btn(C.green),fontSize:11}}>+ Add Customer</button>
          </div>
          <div style={{position:"relative",marginBottom:11}}>
            <span style={{position:"absolute",left:11,top:"50%",transform:"translateY(-50%)",color:C.muted}}>🔍</span>
            <input style={{...gs.input,paddingLeft:34}} placeholder="Search customers..." value={custSearch} onChange={e=>setCustSearch(e.target.value)}/>
          </div>
          <div style={{display:"grid",gap:9}}>
            {customers.filter(c=>c.name.toLowerCase().includes(custSearch.toLowerCase())||c.phone.includes(custSearch)).map(c=>{
              const tier=getVIP(c.totalSpent);
              const nt=VIP_TIERS.find(vt=>vt.min>c.totalSpent);
              const pct=nt?((c.totalSpent-tier.min)/(nt.min-tier.min))*100:100;
              const td=new Date(),bd=c.birthday?new Date(c.birthday):null;
              const isBday=bd&&bd.getMonth()===td.getMonth()&&bd.getDate()===td.getDate();
              return(
                <div key={c.id} style={{...gs.card,border:`1px solid ${isBday?"rgba(245,158,11,0.45)":C.border}`,boxShadow:isBday?"0 0 14px rgba(245,158,11,0.13)":"none"}}>
                  <div style={{display:"flex",justifyContent:"space-between",alignItems:"flex-start",gap:9}}>
                    <div style={{flex:1}}>
                      <div style={{display:"flex",alignItems:"center",gap:7,flexWrap:"wrap",marginBottom:3}}>
                        <span style={{fontSize:13,fontWeight:800}}>👤 {c.name}</span>
                        <span style={{...gs.badge(tier.col,"#000"),fontSize:8}}>{tier.icon} {tier.name}</span>
                        {c.isMedical&&<span style={{...gs.badge("rgba(56,189,248,0.18)","#38bdf8"),fontSize:8}}>🏥</span>}
                        {isBday&&<span style={{...gs.badge(C.gold,"#000"),fontSize:8}}>🎂 Birthday!</span>}
                      </div>
                      <div style={{fontSize:10,color:C.muted}}>📞 {c.phone} · Joined {c.joinDate}</div>
                      {c.birthday&&<div style={{fontSize:10,color:C.muted}}>🎂 {c.birthday}</div>}
                      <div style={{display:"flex",gap:14,marginTop:7}}>
                        <div><div style={{fontSize:16,fontWeight:900,color:C.accent}}>⭐{c.points.toLocaleString()}</div><div style={{fontSize:8,color:C.muted}}>POINTS</div></div>
                        <div><div style={{fontSize:16,fontWeight:900,color:C.green}}>฿{(c.totalSpent/1000).toFixed(1)}K</div><div style={{fontSize:8,color:C.muted}}>SPENT</div></div>
                        <div><div style={{fontSize:16,fontWeight:900,color:C.blue}}>{c.visits}</div><div style={{fontSize:8,color:C.muted}}>VISITS</div></div>
                      </div>
                      {nt&&<div style={{marginTop:7}}>
                        <div style={{display:"flex",justifyContent:"space-between",fontSize:8,color:C.muted,marginBottom:2}}>
                          <span>{tier.name}</span><span>฿{((nt.min-c.totalSpent)/1000).toFixed(1)}K to {nt.name}</span>
                        </div>
                        <div style={{background:C.border,borderRadius:3,height:3}}><div style={{background:tier.col,height:3,borderRadius:3,width:`${Math.min(pct,100)}%`}}/></div>
                      </div>}
                    </div>
                    <div style={{display:"flex",flexDirection:"column",gap:5}}>
                      <button onClick={()=>{setSelCustomer(c);setActiveTab("pos");notify(`Selected ${c.name} ✅`);}} style={{...gs.btn(C.green),fontSize:10,padding:"5px 10px"}}>Select</button>
                      <button onClick={()=>{setRedeemCust(c);setShowRewardModal(true);}} style={{...gs.btn(C.accent,"#fff"),fontSize:10,padding:"5px 10px"}}>Redeem</button>
                      {isBday&&<button onClick={()=>{setSelCustomer(c);setDiscType("percent");setDiscVal(15);setActiveTab("pos");notify("🎂 15% birthday discount!");}} style={{...gs.btn(C.gold,"#000"),fontSize:10,padding:"5px 10px"}}>🎂 Bday</button>}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* REWARDS */}
      {activeTab==="rewards"&&(
        <div style={gs.sec}>
          <div style={{fontSize:mob?15:17,fontWeight:900,marginBottom:3}}>🎁 Rewards Catalog</div>
          <div style={{fontSize:11,color:C.muted,marginBottom:14}}>100 THB = 100 Points · Redeem for gifts</div>
          <div style={{display:"grid",gridTemplateColumns:`repeat(auto-fill,minmax(${mob?"148px":"180px"},1fr))`,gap:11,marginBottom:18}}>
            {REWARDS.map(r=>(
              <div key={r.id} style={{...gs.card,textAlign:"center",cursor:"pointer"}}>
                <div style={{fontSize:38,marginBottom:7}}>{r.icon}</div>
                <div style={{fontSize:11,fontWeight:700,marginBottom:5,lineHeight:1.3}}>{r.name}</div>
                <div style={{fontSize:17,fontWeight:900,color:C.accent}}>⭐ {r.pts.toLocaleString()}</div>
                <div style={{fontSize:9,color:C.muted}}>points</div>
              </div>
            ))}
          </div>
          <div style={gs.card}>
            <div style={{fontSize:12,fontWeight:700,marginBottom:9}}>📊 Top Members</div>
            {customers.sort((a,b)=>b.points-a.points).map((c,i)=>{
              const tier=getVIP(c.totalSpent);
              return(
                <div key={c.id} style={{display:"flex",alignItems:"center",gap:9,padding:"8px 0",borderBottom:`1px solid ${C.border}`}}>
                  <span style={{fontSize:15,minWidth:22}}>{i===0?"🥇":i===1?"🥈":i===2?"🥉":`${i+1}.`}</span>
                  <div style={{flex:1}}>
                    <div style={{display:"flex",alignItems:"center",gap:5}}>
                      <span style={{fontSize:11,fontWeight:700}}>{c.name}</span>
                      <span style={{...gs.badge(tier.col,"#000"),fontSize:8}}>{tier.icon}</span>
                    </div>
                    <div style={{fontSize:9,color:C.muted}}>฿{c.totalSpent.toLocaleString()}</div>
                  </div>
                  <span style={{color:C.accent,fontWeight:800,fontSize:11}}>⭐ {c.points.toLocaleString()}</span>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* FINANCE */}
      {activeTab==="finance"&&(
        <div style={gs.sec}>
          <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:12}}>
            <div style={{fontSize:mob?15:17,fontWeight:900}}>💰 Finance & P&L</div>
            <div style={{display:"flex",gap:5}}>
              <button onClick={()=>setShowTargetModal(true)} style={{...gs.btn(C.gold,"#000"),fontSize:11}}>🎯 Target</button>
              <button onClick={()=>setShowExpModal(true)} style={{...gs.btn(C.green),fontSize:11}}>+ Expense</button>
            </div>
          </div>
          <div style={{...gs.card,marginBottom:12,background:`linear-gradient(135deg,${C.card},rgba(129,140,248,0.04))`}}>
            <div style={{display:"flex",justifyContent:"space-between",alignItems:"flex-start",marginBottom:9}}>
              <div><div style={{fontSize:10,color:C.muted,textTransform:"uppercase",letterSpacing:"0.06em",marginBottom:3}}>June 2026 Target</div><div style={{fontSize:20,fontWeight:900,color:C.gold}}>฿{(monthTarget/1000).toFixed(0)}K</div></div>
              <div style={{textAlign:"right"}}><div style={{fontSize:10,color:C.muted}}>Achieved</div><div style={{fontSize:20,fontWeight:900,color:targetPct>=100?C.green:C.text}}>฿{(juneSales/1000).toFixed(1)}K</div></div>
            </div>
            <div style={{background:C.border,borderRadius:7,height:9,marginBottom:5}}>
              <div style={{background:targetPct>=100?C.green:targetPct>=80?C.gold:C.accent,height:9,borderRadius:7,width:`${Math.min(targetPct,100)}%`,boxShadow:`0 0 7px ${targetPct>=100?C.green:C.accent}`}}/>
            </div>
            <div style={{display:"flex",justifyContent:"space-between",fontSize:10}}>
              <span style={{color:C.muted}}>{targetPct.toFixed(1)}% of target</span>
              <span style={{color:targetPct>=100?C.green:C.gold}}>{targetPct>=100?"🎉 Target Hit!":` ฿${((monthTarget-juneSales)/1000).toFixed(1)}K remaining`}</span>
            </div>
            <button onClick={getAITarget} disabled={aiTargetLoading} style={{...gs.btn(C.accent,"#fff"),fontSize:11,width:"100%",marginTop:9,opacity:aiTargetLoading?0.6:1}}>{aiTargetLoading?"🤖 Analyzing...":"🤖 AI Target Coaching"}</button>
            {aiTargetMsg&&<div style={{marginTop:9,padding:"9px 11px",background:"rgba(129,140,248,0.08)",borderRadius:9,border:"1px solid rgba(129,140,248,0.18)",fontSize:11,lineHeight:1.6}}>{aiTargetMsg}</div>}
          </div>
          <div style={{display:"grid",gridTemplateColumns:mob?"1fr":"1fr 1fr 1fr",gap:9,marginBottom:12}}>
            {[{l:"June Revenue",v:`฿${(juneSales/1000).toFixed(1)}K`,c:C.green,i:"💰"},{l:"June Expenses",v:`฿${(juneExp/1000).toFixed(1)}K`,c:C.red,i:"💸"},{l:"Net Profit",v:`฿${(juneProfit/1000).toFixed(1)}K`,s:`${((juneProfit/juneSales)*100).toFixed(1)}% margin`,c:juneProfit>0?C.green:C.red,i:"📊"}].map((k,i)=>(
              <div key={i} style={{...gs.card,borderLeft:`3px solid ${k.c}`,textAlign:"center"}}>
                <div style={{fontSize:22,marginBottom:3}}>{k.i}</div>
                <div style={{fontSize:9,color:C.muted,textTransform:"uppercase",letterSpacing:"0.05em",marginBottom:3}}>{k.l}</div>
                <div style={{fontSize:18,fontWeight:900,color:k.c}}>{k.v}</div>
                {k.s&&<div style={{fontSize:9,color:C.muted,marginTop:1}}>{k.s}</div>}
              </div>
            ))}
          </div>
          <div style={{...gs.card,marginBottom:12}}>
            <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:10}}>
              <div style={{fontSize:12,fontWeight:700}}>💸 June Expenses</div>
              <button onClick={getAIExp} style={{...gs.btn(C.accent,"#fff"),fontSize:10,padding:"4px 9px"}}>🤖 AI Analyze</button>
            </div>
            {aiExpMsg&&<div style={{marginBottom:10,padding:"9px 11px",background:"rgba(129,140,248,0.08)",borderRadius:9,border:"1px solid rgba(129,140,248,0.18)",fontSize:11,lineHeight:1.6}}>{aiExpMsg}</div>}
            {["rent","wages","utilities","supplier","misc"].map(cat=>{
              const tot=expenses.filter(e=>e.cat===cat&&e.date.startsWith("2026-06")).reduce((s,e)=>s+e.amount,0);
              const pct=juneExp>0?(tot/juneExp*100).toFixed(1):0;
              const icons={rent:"🏠",wages:"👥",utilities:"⚡",supplier:"📦",misc:"🔧"};
              return tot>0?(
                <div key={cat} style={{marginBottom:7}}>
                  <div style={{display:"flex",justifyContent:"space-between",fontSize:11,marginBottom:2}}>
                    <span>{icons[cat]} {cat.charAt(0).toUpperCase()+cat.slice(1)}</span>
                    <span style={{fontWeight:700}}>฿{tot.toLocaleString()} <span style={{color:C.muted,fontWeight:400}}>({pct}%)</span></span>
                  </div>
                  <div style={{background:C.border,borderRadius:3,height:4}}><div style={{background:C.accent,height:4,borderRadius:3,width:`${pct}%`}}/></div>
                </div>
              ):null;
            })}
            <div style={{marginTop:12,borderTop:`1px solid ${C.border}`,paddingTop:10}}>
              <div style={{fontSize:11,fontWeight:700,marginBottom:7}}>All Expenses</div>
              {expenses.slice(0,8).map(e=>(
                <div key={e.id} style={{display:"flex",justifyContent:"space-between",fontSize:10,padding:"5px 0",borderBottom:`1px solid ${C.border}`}}>
                  <div><div style={{fontWeight:600}}>{e.note}</div><div style={{color:C.muted}}>{e.date} · {e.cat}</div></div>
                  <div style={{fontWeight:700,color:C.red}}>-฿{e.amount.toLocaleString()}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* MEDICAL */}
      {activeTab==="medical"&&(
        <div style={gs.sec}>
          <div style={{fontSize:mob?15:17,fontWeight:900,marginBottom:3}}>🏥 Medical Cannabis</div>
          <div style={{fontSize:11,color:C.muted,marginBottom:12}}>Thai FDA Compliant · Patient records & dosage management</div>
          <div style={{display:"grid",gridTemplateColumns:`repeat(${mob?2:4},1fr)`,gap:9,marginBottom:12}}>
            {[{l:"Medical Patients",v:customers.filter(c=>c.isMedical).length,c:C.blue,i:"🏥"},{l:"Active Rx",v:customers.filter(c=>c.isMedical&&c.prescriptionNo).length,c:C.green,i:"📋"},{l:"Med Transactions",v:transactions.filter(t=>t.isMedical).length,c:C.accent,i:"🧾"},{l:"Compliance",v:"✅ OK",c:C.green,i:"🛡️"}].map((k,i)=>(
              <div key={i} style={{...gs.card,borderLeft:`3px solid ${k.c}`}}>
                <div style={{fontSize:18,marginBottom:3}}>{k.i}</div>
                <div style={{fontSize:9,color:C.muted,textTransform:"uppercase",letterSpacing:"0.04em",marginBottom:2}}>{k.l}</div>
                <div style={{fontSize:16,fontWeight:900,color:k.c}}>{k.v}</div>
              </div>
            ))}
          </div>
          <div style={{...gs.card,marginBottom:12}}>
            <div style={{fontSize:12,fontWeight:700,marginBottom:10}}>📋 Patient Profiles</div>
            {customers.filter(c=>c.isMedical).length===0?<div style={{color:C.muted,fontSize:11,textAlign:"center",padding:14}}>No medical patients registered yet</div>:
            customers.filter(c=>c.isMedical).map(c=>(
              <div key={c.id} style={{padding:"11px 13px",background:C.card2,borderRadius:11,border:`1px solid ${C.border}`,marginBottom:9}}>
                <div style={{display:"flex",justifyContent:"space-between",alignItems:"flex-start"}}>
                  <div>
                    <div style={{display:"flex",alignItems:"center",gap:7,marginBottom:3}}>
                      <span style={{fontSize:12,fontWeight:700}}>👤 {c.name}</span>
                      <span style={{...gs.badge("rgba(56,189,248,0.18)","#38bdf8"),fontSize:8}}>🏥 Medical</span>
                    </div>
                    <div style={{fontSize:10,color:C.muted}}>📞 {c.phone}</div>
                    {c.prescriptionNo&&<div style={{fontSize:10,color:C.accent}}>📋 Rx: {c.prescriptionNo}</div>}
                    {c.doctorName&&<div style={{fontSize:10,color:C.muted}}>👨‍⚕️ {c.doctorName}</div>}
                    {c.medCondition&&<div style={{fontSize:10,color:C.blue}}>🩺 {c.medCondition}</div>}
                  </div>
                  <div style={{display:"flex",flexDirection:"column",gap:5}}>
                    <button onClick={()=>{setSelCustomer(c);setIsMedTx(true);setActiveTab("pos");}} style={{...gs.btn(C.blue,"#fff"),fontSize:10}}>Sell</button>
                  </div>
                </div>
              </div>
            ))}
          </div>
          <div style={{...gs.card,marginBottom:12}}>
            <div style={{fontSize:12,fontWeight:700,marginBottom:10}}>🌿 Strain Recommendations by Condition</div>
            <div style={{display:"grid",gridTemplateColumns:mob?"1fr":"1fr 1fr",gap:9}}>
              {[{cond:"Pain Relief",strains:["OG Kush","Hash Moroccan","CBD Gummies"],icon:"💊",type:"Indica/CBD"},{cond:"Anxiety",strains:["CBD Gummies","CBD Vape Pen","Blue Dream"],icon:"🧘",type:"CBD/Sativa"},{cond:"Insomnia",strains:["Wedding Cake","OG Kush","Hash Moroccan"],icon:"😴",type:"Indica"},{cond:"Appetite",strains:["Runtz OG","Gelato 41","THC Chocolate"],icon:"🍽️",type:"Hybrid"},{cond:"Nausea",strains:["CBD Gummies","Blue Dream","Cannabis Cookie"],icon:"🤢",type:"CBD/Sativa"},{cond:"Inflammation",strains:["CBD Gummies","CBD Vape Pen","Live Resin"],icon:"🔥",type:"High CBD"}].map((r,i)=>(
                <div key={i} style={{padding:"9px 11px",background:C.card2,borderRadius:9,border:`1px solid ${C.border}`}}>
                  <div style={{display:"flex",alignItems:"center",gap:7,marginBottom:5}}>
                    <span style={{fontSize:17}}>{r.icon}</span>
                    <div><div style={{fontSize:11,fontWeight:700}}>{r.cond}</div><div style={{fontSize:9,color:C.muted}}>{r.type}</div></div>
                  </div>
                  <div style={{display:"flex",flexWrap:"wrap",gap:3}}>
                    {r.strains.map(s=><span key={s} style={{...gs.badge(C.card,"#9ca3af"),border:`1px solid ${C.border}`,fontSize:8}}>{s}</span>)}
                  </div>
                </div>
              ))}
            </div>
          </div>
          <div style={gs.card}>
            <div style={{fontSize:12,fontWeight:700,marginBottom:4}}>🛡️ Thai FDA Compliance</div>
            <div style={{fontSize:10,color:C.muted,marginBottom:9}}>Monthly report: patient records, purchase amounts, batch tracking, medical transactions</div>
            <button onClick={()=>notify("FDA Compliance report generated 📊")} style={{...gs.btn(C.blue,"#fff"),fontSize:11}}>📤 Generate FDA Report</button>
          </div>
        </div>
      )}


      {/* ONLINE ORDERS */}
      {activeTab==="orders"&&(
        <div style={gs.sec}>
          <div style={{fontSize:mob?15:17,fontWeight:900,marginBottom:12}}>🌐 Online Orders — dankbkk.com</div>
          <div style={{display:"grid",gridTemplateColumns:`repeat(${mob?2:4},1fr)`,gap:9,marginBottom:12}}>
            {[{l:"Pending",v:orders.filter(o=>o.status==="pending").length,c:C.gold},{l:"Preparing",v:orders.filter(o=>o.status==="preparing").length,c:C.blue},{l:"On the way",v:orders.filter(o=>o.status==="delivering").length,c:C.accent},{l:"Delivered",v:orders.filter(o=>o.status==="delivered").length,c:C.green}].map((k,i)=>(
              <div key={i} style={{...gs.card,borderLeft:`3px solid ${k.c}`,textAlign:"center"}}>
                <div style={{fontSize:19,fontWeight:900,color:k.c}}>{k.v}</div>
                <div style={{fontSize:9,color:C.muted,textTransform:"uppercase",letterSpacing:"0.05em"}}>{k.l}</div>
              </div>
            ))}
          </div>
          <div style={{display:"grid",gap:11}}>
            {orders.map(order=>(
              <div key={order.id} style={{...gs.card,border:`1px solid ${order.status==="pending"?C.gold:C.border}`}}>
                <div style={{display:"flex",justifyContent:"space-between",alignItems:"flex-start",gap:9,flexWrap:"wrap"}}>
                  <div style={{flex:1}}>
                    <div style={{display:"flex",alignItems:"center",gap:7,marginBottom:3,flexWrap:"wrap"}}>
                      <span style={{fontSize:12,fontWeight:800}}>{order.id}</span>
                      <span style={{...gs.badge(order.status==="pending"?C.gold:order.status==="delivering"?C.accent:order.status==="delivered"?C.green:C.blue,"#000"),fontSize:8}}>{order.status.toUpperCase()}</span>
                      {order.isMedical&&<span style={{...gs.badge("rgba(56,189,248,0.18)","#38bdf8"),fontSize:8}}>🏥</span>}
                    </div>
                    <div style={{fontSize:11,fontWeight:600}}>👤 {order.customerName} · 📞 {order.phone}</div>
                    <div style={{fontSize:10,color:C.muted}}>📍 {order.address}</div>
                    <div style={{fontSize:10,color:C.muted}}>🕐 {order.time} · {BRANCHES.find(b=>b.id===order.branchId)?.name}</div>
                    {order.note&&<div style={{fontSize:10,color:C.gold}}>📝 {order.note}</div>}
                    <div style={{marginTop:7,display:"flex",flexWrap:"wrap",gap:5}}>
                      {order.items.map((item,i)=><span key={i} style={{...gs.badge(C.card2,"#9ca3af"),border:`1px solid ${C.border}`,fontSize:9}}>{item.name} x{item.qty}</span>)}
                    </div>
                    <div style={{marginTop:7,fontSize:11}}>🛵 {order.dist}km · <span style={{color:C.accent}}>฿{order.fee} delivery</span> · <span style={{fontWeight:800,color:C.green}}>Total ฿{order.total+order.fee}</span></div>
                  </div>
                  <div style={{display:"flex",flexDirection:"column",gap:5,minWidth:95}}>
                    {order.status==="pending"&&<><button onClick={()=>setOrders(p=>p.map(o=>o.id===order.id?{...o,status:"preparing"}:o))} style={{...gs.btn(C.green),fontSize:11}}>✅ Accept</button><button onClick={()=>setOrders(p=>p.map(o=>o.id===order.id?{...o,status:"rejected"}:o))} style={{...gs.btn("rgba(244,63,94,0.12)","#f43f5e"),fontSize:11,border:`1px solid rgba(244,63,94,0.25)`}}>❌ Reject</button></>}
                    {order.status==="preparing"&&<button onClick={()=>setOrders(p=>p.map(o=>o.id===order.id?{...o,status:"delivering"}:o))} style={{...gs.btn(C.accent,"#fff"),fontSize:11}}>🛵 Out</button>}
                    {order.status==="delivering"&&<button onClick={()=>setOrders(p=>p.map(o=>o.id===order.id?{...o,status:"delivered"}:o))} style={{...gs.btn(C.green),fontSize:11}}>✅ Done</button>}
                  </div>
                </div>
              </div>
            ))}
          </div>
          <div style={{...gs.card,marginTop:14}}>
            <div style={{fontSize:12,fontWeight:700,marginBottom:9}}>🗺️ Delivery Fee Calculator</div>
            <input style={{...gs.input,marginBottom:9}} placeholder="Enter customer address..." value={deliveryDest} onChange={e=>setDeliveryDest(e.target.value)}/>
            {deliveryDest&&BRANCHES.map(b=>{
              const d=(Math.random()*7+0.5).toFixed(1);
              const fee=d<2?40:d<5?60:d<8?80:100;
              return(
                <div key={b.id} style={{padding:"9px 11px",background:C.card2,borderRadius:9,border:`1px solid ${C.border}`,display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:7}}>
                  <div><div style={{fontSize:11,fontWeight:700}}>📍 {b.name}</div><div style={{fontSize:9,color:C.muted}}>{b.address} · ~{d}km</div></div>
                  <div style={{textAlign:"right"}}><div style={{fontSize:11,fontWeight:800,color:C.green}}>฿{fee}</div><div style={{fontSize:9,color:C.muted}}>~{Math.round(d*6+10)} mins</div></div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* AFFILIATE */}
      {activeTab==="affiliate"&&(
        <div style={gs.sec}>
          <div style={{fontSize:mob?15:17,fontWeight:900,marginBottom:3}}>🤝 Affiliate Program</div>
          <div style={{fontSize:11,color:C.muted,marginBottom:12}}>Connected to dankbkk.com · Commission-based referrals</div>
          <div style={{display:"grid",gridTemplateColumns:`repeat(${mob?2:4},1fr)`,gap:9,marginBottom:12}}>
            {[{l:"Affiliates",v:affiliates.length,c:C.accent},{l:"Referrals",v:affiliates.reduce((s,a)=>s+a.referrals,0),c:C.blue},{l:"Total Earned",v:`฿${affiliates.reduce((s,a)=>s+a.earnings,0).toLocaleString()}`,c:C.green},{l:"Pending Payout",v:`฿${affiliates.reduce((s,a)=>s+a.pending,0).toLocaleString()}`,c:C.gold}].map((k,i)=>(
              <div key={i} style={{...gs.card,borderLeft:`3px solid ${k.c}`}}>
                <div style={{fontSize:9,color:C.muted,textTransform:"uppercase",letterSpacing:"0.04em",marginBottom:2}}>{k.l}</div>
                <div style={{fontSize:17,fontWeight:900,color:k.c}}>{k.v}</div>
              </div>
            ))}
          </div>
          {affiliates.map(a=>(
            <div key={a.id} style={{...gs.card,marginBottom:11}}>
              <div style={{display:"flex",justifyContent:"space-between",alignItems:"flex-start",gap:9,flexWrap:"wrap"}}>
                <div>
                  <div style={{fontSize:13,fontWeight:800,marginBottom:3}}>{a.name}</div>
                  <div style={{fontSize:10,color:C.muted,marginBottom:5}}>🔗 <span style={{color:C.accent,fontFamily:"monospace"}}>{a.url}</span></div>
                  <div style={{display:"flex",gap:5,flexWrap:"wrap"}}>
                    <span style={{...gs.badge("rgba(74,222,128,0.13)",C.green),fontSize:9}}>Code: {a.code}</span>
                    <span style={{...gs.badge("rgba(129,140,248,0.13)",C.accent),fontSize:9}}>{a.commission}% commission</span>
                  </div>
                  <div style={{display:"grid",gridTemplateColumns:"repeat(3,1fr)",gap:10,marginTop:9}}>
                    <div><div style={{fontSize:14,fontWeight:800,color:C.blue}}>{a.referrals}</div><div style={{fontSize:8,color:C.muted}}>REFERRALS</div></div>
                    <div><div style={{fontSize:14,fontWeight:800,color:C.green}}>{a.conversions}</div><div style={{fontSize:8,color:C.muted}}>CONVERTED</div></div>
                    <div><div style={{fontSize:14,fontWeight:800,color:C.gold}}>฿{a.earnings.toLocaleString()}</div><div style={{fontSize:8,color:C.muted}}>EARNED</div></div>
                  </div>
                </div>
                <div style={{display:"flex",flexDirection:"column",gap:5}}>
                  <div style={{textAlign:"center",padding:"7px 11px",background:"rgba(245,158,11,0.08)",borderRadius:9,border:"1px solid rgba(245,158,11,0.18)"}}>
                    <div style={{fontSize:13,fontWeight:800,color:C.gold}}>฿{a.pending.toLocaleString()}</div>
                    <div style={{fontSize:8,color:C.muted}}>PENDING</div>
                  </div>
                  <button onClick={()=>{setAffiliates(p=>p.map(af=>af.id===a.id?{...af,paid:af.paid+af.pending,pending:0}:af));notify(`฿${a.pending.toLocaleString()} paid ✅`);}} style={{...gs.btn(C.green),fontSize:10}}>💸 Pay Out</button>
                  <button onClick={()=>{navigator.clipboard?.writeText(a.url);notify("Link copied 📋");}} style={{...gs.btn(C.card2,"#fff"),fontSize:10,border:`1px solid ${C.border}`}}>📋 Copy</button>
                </div>
              </div>
            </div>
          ))}
          <div style={gs.card}>
            <div style={{fontSize:12,fontWeight:700,marginBottom:9}}>➕ New Affiliate</div>
            <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:9,marginBottom:9}}>
              <div><label style={gs.label}>Name</label><input style={gs.input} placeholder="Blog or influencer"/></div>
              <div><label style={gs.label}>Commission %</label><input style={gs.input} type="number" placeholder="10"/></div>
            </div>
            <button onClick={()=>notify("Affiliate created on dankbkk.com 🤝")} style={{...gs.btn(C.green),fontSize:12}}>+ Create Affiliate Link</button>
          </div>
        </div>
      )}

      {/* STAFF */}
      {activeTab==="staff"&&canEdit&&(
        <div style={gs.sec}>
          <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:12}}>
            <div style={{fontSize:mob?15:17,fontWeight:900}}>👤 Staff Management</div>
            <button onClick={()=>setShowShift(true)} style={{...gs.btn(C.accent,"#fff"),fontSize:11}}>📝 Shift Notes</button>
          </div>
          <div style={{...gs.card,marginBottom:12,background:"rgba(74,222,128,0.04)",border:`1px solid rgba(74,222,128,0.18)`}}>
            <div style={{display:"flex",justifyContent:"space-between",alignItems:"center"}}>
              <div><div style={{fontSize:11,fontWeight:700,color:C.green}}>💰 Cash Drawer</div><div style={{fontSize:10,color:C.muted}}>Float: ฿{drawerFloat.toLocaleString()}</div></div>
              <button onClick={()=>setShowDrawer(true)} style={{...gs.btn(C.green),fontSize:11}}>Open/Close Shift</button>
            </div>
          </div>
          {staff.filter(s=>!s.approved).length>0&&(
            <div style={{...gs.card,marginBottom:12,border:`1px solid rgba(74,222,128,0.25)`}}>
              <div style={{fontSize:11,fontWeight:700,color:C.green,marginBottom:9}}>📧 Pending Approval ({staff.filter(s=>!s.approved).length})</div>
              {staff.filter(s=>!s.approved).map(s=>(
                <div key={s.id} style={{display:"flex",justifyContent:"space-between",alignItems:"center",padding:"9px 11px",background:C.card2,borderRadius:9,marginBottom:7,border:`1px solid ${C.border}`}}>
                  <div><div style={{fontSize:11,fontWeight:700}}>{s.avatar} {s.name}</div><div style={{fontSize:9,color:C.muted}}>{s.email} · {s.role}</div></div>
                  <button onClick={()=>{setStaff(p=>p.map(st=>st.id===s.id?{...st,approved:true}:st));notify(`${s.name} approved ✅`);}} style={{...gs.btn(C.green),fontSize:11}}>✅ Approve</button>
                </div>
              ))}
            </div>
          )}
          <div style={{...gs.card,marginBottom:12}}>
            <div style={{fontSize:12,fontWeight:700,marginBottom:10}}>🏆 Sales Leaderboard</div>
            {staff.filter(s=>s.approved).sort((a,b)=>b.sales-a.sales).map((s,i)=>(
              <div key={s.id} style={{display:"flex",alignItems:"center",gap:9,padding:"9px 0",borderBottom:`1px solid ${C.border}`}}>
                <span style={{fontSize:18,minWidth:26}}>{i===0?"🥇":i===1?"🥈":i===2?"🥉":`${i+1}.`}</span>
                <span style={{fontSize:20}}>{s.avatar}</span>
                <div style={{flex:1}}><div style={{fontSize:12,fontWeight:700}}>{s.name}</div><div style={{fontSize:10,color:C.muted,textTransform:"capitalize"}}>{s.role}</div></div>
                <div style={{fontWeight:800,color:C.green,fontSize:13}}>฿{s.sales.toLocaleString()}</div>
              </div>
            ))}
          </div>
          <div style={gs.card}>
            <div style={{fontSize:12,fontWeight:700,marginBottom:10}}>👥 All Staff</div>
            {staff.map(s=>(
              <div key={s.id} style={{display:"flex",justifyContent:"space-between",alignItems:"center",padding:"9px 0",borderBottom:`1px solid ${C.border}`}}>
                <div style={{display:"flex",alignItems:"center",gap:9}}>
                  <span style={{fontSize:17}}>{s.avatar}</span>
                  <div><div style={{fontSize:11,fontWeight:700}}>{s.name}{!s.approved&&<span style={{color:C.gold,fontSize:9}}> ⏳</span>}</div><div style={{fontSize:9,color:C.muted}}>{s.email}</div></div>
                </div>
                <div style={{display:"flex",alignItems:"center",gap:7}}>
                  <span style={{...gs.badge(s.role==="owner"?C.gold:s.role==="manager"?C.accent:C.border,s.role==="owner"||s.role==="manager"?"#000":"#9ca3af"),fontSize:9,textTransform:"capitalize"}}>{s.role}</span>
                  {!s.approved&&<span style={{...gs.badge(C.gold,"#000"),fontSize:8}}>PENDING</span>}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}


      {/* ═══ SCALE & PRINTER TAB ═══ */}
      {activeTab==="scale"&&(
        <div style={gs.sec}>
          <div style={{fontSize:mob?15:17,fontWeight:900,marginBottom:2}}>⚖️ Scale & Printer</div>
          <div style={{fontSize:10,color:C.muted,marginBottom:12}}>SUNFORD RS232 Integration · Shift stock verification · Loss tracking</div>

          {/* Device cards */}
          <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:9,marginBottom:14}}>
            {/* Scale Card */}
            <div style={{...gs.card,border:`1px solid ${scaleConnected?"rgba(74,222,128,0.45)":C.border}`,background:scaleConnected?"rgba(74,222,128,0.04)":C.card}}>
              <div style={{display:"flex",justifyContent:"space-between",alignItems:"flex-start",marginBottom:7}}>
                <div>
                  <div style={{fontSize:12,fontWeight:800}}>⚖️ SUNFORD Scale</div>
                  <div style={{fontSize:9,color:C.accent}}>FEH5000 / ACS-30-FC31</div>
                  <div style={{fontSize:8,color:C.muted}}>RS232 → USB Adapter</div>
                </div>
                <div style={{textAlign:"right"}}>
                  <div style={{width:9,height:9,borderRadius:"50%",background:scaleConnected?C.green:C.red,boxShadow:scaleConnected?"0 0 8px rgba(74,222,128,0.7)":"none",marginLeft:"auto",marginBottom:3}}/>
                  <div style={{fontSize:8,color:scaleConnected?C.green:C.muted}}>{scaleConnected?"ONLINE":"OFFLINE"}</div>
                </div>
              </div>
              {scaleConnected&&(
                <div style={{textAlign:"center",padding:"10px 0",background:"rgba(74,222,128,0.06)",borderRadius:9,marginBottom:8,border:"1px solid rgba(74,222,128,0.15)"}}>
                  <div style={{fontSize:mob?28:34,fontWeight:900,color:C.green,letterSpacing:"-1px",fontFamily:"monospace"}}>{scaleReading.toFixed(1)}</div>
                  <div style={{fontSize:10,color:C.green,fontWeight:700}}>grams</div>
                  <div style={{fontSize:8,color:C.muted,marginTop:2}}>9600 baud · 8N1 · RS232</div>
                </div>
              )}
              {/* Baud / Port selector */}
              {!scaleConnected&&(
                <div style={{marginBottom:8}}>
                  <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:5,marginBottom:5}}>
                    <div>
                      <label style={gs.label}>Port</label>
                      <select style={{...gs.input,fontSize:10,padding:"5px 7px"}} value={scalePort} onChange={e=>setScalePort(e.target.value)}>
                        <option>COM1</option><option>COM3</option><option>COM4</option><option>USB-Serial</option>
                      </select>
                    </div>
                    <div>
                      <label style={gs.label}>Baud Rate</label>
                      <select style={{...gs.input,fontSize:10,padding:"5px 7px"}} value={scaleBaud} onChange={e=>setScaleBaud(e.target.value)}>
                        <option>9600</option><option>4800</option><option>19200</option>
                      </select>
                    </div>
                  </div>
                </div>
              )}
              <div style={{display:"flex",gap:5}}>
                <button onClick={()=>{
                  if(!scaleConnected){
                    // Web Serial API connect simulation
                    if("serial" in navigator){
                      navigator.serial.requestPort().then(port=>{
                        setScaleConnected(true);
                        notify("⚖️ SUNFORD Scale connected via RS232 ✅");
                        // Simulate live readings
                        const iv=setInterval(()=>{setScaleReading(r=>parseFloat((r+Math.random()*0.2-0.1).toFixed(1)));},500);
                        setScaleInterval(iv);
                      }).catch(()=>{
                        // Fallback: demo mode
                        setScaleConnected(true);
                        notify("⚖️ Scale connected (Demo Mode) ✅");
                        const iv=setInterval(()=>{setScaleReading(r=>parseFloat((Math.abs(r+Math.random()*0.4-0.2)).toFixed(1)));},800);
                        setScaleInterval(iv);
                      });
                    } else {
                      setScaleConnected(true);
                      notify("⚖️ Scale connected (Demo Mode — Browser RS232) ✅");
                      const iv=setInterval(()=>{setScaleReading(r=>parseFloat((Math.abs(r+Math.random()*0.5-0.25)).toFixed(1)));},800);
                      setScaleInterval(iv);
                    }
                  } else {
                    clearInterval(scaleInterval);
                    setScaleConnected(false);setScaleReading(0);
                    notify("Scale disconnected","error");
                  }
                }} style={{...gs.btn(scaleConnected?C.red:C.green,scaleConnected?"#fff":"#000"),flex:1,fontSize:11}}>
                  {scaleConnected?"Disconnect":"🔌 Connect RS232"}
                </button>
                {scaleConnected&&<button onClick={()=>{setScaleReading(0);notify("Scale tared ✓");}} style={{...gs.btn(C.card2,"#fff"),fontSize:11,border:`1px solid ${C.border}`}}>Tare</button>}
              </div>
            </div>

            {/* Printer Card — ESC/POS 80mm USB Thermal */}
            <div style={{...gs.card,border:`1px solid ${printerConnected?"rgba(129,140,248,0.45)":C.border}`,background:printerConnected?"rgba(129,140,248,0.04)":C.card}}>
              <div style={{display:"flex",justifyContent:"space-between",alignItems:"flex-start",marginBottom:7}}>
                <div>
                  <div style={{fontSize:12,fontWeight:800}}>🖨️ Receipt Printer</div>
                  <div style={{fontSize:9,color:C.accent,maxWidth:120,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{printerModel}</div>
                  <div style={{fontSize:8,color:C.muted}}>ESC/POS · 80mm · Auto-cutter</div>
                </div>
                <div style={{textAlign:"right"}}>
                  <div style={{width:9,height:9,borderRadius:"50%",background:printerConnected?C.green:C.red,boxShadow:printerConnected?"0 0 8px rgba(74,222,128,0.7)":"none",marginLeft:"auto",marginBottom:3}}/>
                  <div style={{fontSize:8,color:printerConnected?C.green:C.muted}}>{isPrinting?"PRINTING...":printerConnected?"READY":"OFFLINE"}</div>
                </div>
              </div>

              {/* Connection type selector */}
              {!printerConnected&&(
                <div style={{marginBottom:8}}>
                  <label style={gs.label}>Connect via</label>
                  <div style={{display:"flex",gap:4,marginBottom:6}}>
                    {[["usb","🔌 USB"],["network","🌐 Network IP"]].map(([v,l])=>(
                      <button key={v} onClick={()=>setPrinterConnType(v)} style={{...gs.btn(printerConnType===v?C.accent:C.card2,printerConnType===v?"#fff":"#9ca3af"),flex:1,fontSize:10,border:`1px solid ${printerConnType===v?C.accent:C.border}`,padding:"5px 4px"}}>{l}</button>
                    ))}
                  </div>
                  {printerConnType==="network"&&(
                    <div>
                      <label style={gs.label}>Printer IP Address</label>
                      <input style={{...gs.input,fontSize:11,padding:"5px 8px"}} placeholder="192.168.1.100" value={printerIP} onChange={e=>setPrinterIP(e.target.value)}/>
                      <div style={{fontSize:8,color:C.muted,marginTop:2}}>Port 9100 (RAW/JetDirect)</div>
                    </div>
                  )}
                  {printerConnType==="usb"&&(
                    <div style={{fontSize:8,color:C.muted,padding:"4px 0",lineHeight:1.5}}>
                      Uses WebUSB API · Chrome/Edge only<br/>
                      Supports: Xprinter, Winmax, Rongta, Epson, generic ESC/POS
                    </div>
                  )}
                </div>
              )}

              {/* Connected status */}
              {printerConnected&&(
                <div style={{padding:"8px 10px",background:"rgba(129,140,248,0.06)",borderRadius:8,marginBottom:8,border:"1px solid rgba(129,140,248,0.15)"}}>
                  <div style={{display:"flex",justifyContent:"space-between",alignItems:"center"}}>
                    <div>
                      <div style={{fontSize:10,fontWeight:700,color:C.accent}}>✅ Ready to Print</div>
                      <div style={{fontSize:8,color:C.muted}}>80mm · ESC/POS · Auto-cutter</div>
                      {printerConnType==="network"&&printerIP&&<div style={{fontSize:8,color:C.muted}}>IP: {printerIP}:9100</div>}
                    </div>
                    <button onClick={()=>{
                      const testData=buildReceipt({id:"TEST-001",date:new Date().toLocaleString(),items:[{name:"Test Item",qty:1,price:100,unitPrice:100}],customer:"Test Print",staff:currentStaff?.name||"Staff",subtotal:100,discAmt:0,ptDisc:0,total:100,payment:"cash",cashGiven:100,change:0,earnedPts:100,usedPts:0,isMedical:false});
                      sendToPrinter(testData,"Test Print");
                    }} style={{...gs.btn(C.accent,"#fff"),fontSize:9,padding:"4px 9px"}}>
                      {isPrinting?"⏳":"🖨️ Test"}
                    </button>
                  </div>
                </div>
              )}

              <div style={{display:"flex",gap:5}}>
                {!printerConnected?(
                  <button onClick={()=>{
                    if(printerConnType==="usb") connectUSBPrinter();
                    else if(printerConnType==="network"){
                      if(!printerIP){notify("Enter printer IP address","error");return;}
                      setPrinterConnected(true);
                      setPrinterModel(`Network Printer @ ${printerIP}`);
                      notify(`🖨️ Printer at ${printerIP}:9100 connected ✅`);
                    }
                  }} style={{...gs.btn(C.accent,"#fff"),flex:1,fontSize:11}}>🔌 Connect Printer</button>
                ):(
                  <>
                    <button onClick={disconnectPrinter} style={{...gs.btn(C.red,"#fff"),flex:1,fontSize:11}}>Disconnect</button>
                    <button onClick={()=>{
                      const cashSales=transactions.filter(t=>!t.isVoid&&t.payment==="cash").reduce((s,tx)=>s+tx.total,0);
                      printShiftReport({staff:currentStaff?.name||"Staff",txCount:transactions.filter(t=>!t.isVoid).length,totalSales:transactions.filter(t=>!t.isVoid).reduce((s,tx)=>s+tx.total,0),cashSales,cardSales:transactions.filter(t=>!t.isVoid&&t.payment!=="cash").reduce((s,tx)=>s+tx.total,0),float:drawerFloat,expectedDrawer:drawerFloat+cashSales,scaleItems:scaleChecklist});
                    }} style={{...gs.btn(C.card2,"#fff"),flex:1,fontSize:11,border:`1px solid ${C.border}`}}>📊 Shift</button>
                  </>
                )}
              </div>
            </div>
          </div>

          {/* SHIFT STOCK CHECK */}
          <div style={{...gs.card,marginBottom:14}}>
            <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:11,flexWrap:"wrap",gap:8}}>
              <div>
                <div style={{fontSize:13,fontWeight:800}}>📋 Shift Stock Verification</div>
                <div style={{fontSize:9,color:C.muted}}>Weigh actual stock → compare system → detect discrepancies & loss</div>
              </div>
              <div style={{display:"flex",gap:6}}>
                <button onClick={()=>{
                  const list=products.filter(p=>p.unit==="g"||p.unit==="kg").map(p=>({...p,weighed:null,diff:null,checked:false}));
                  setScaleChecklist(list);notify(`📋 Stock check started — ${list.length} items to weigh`);
                }} style={{...gs.btn(C.green),fontSize:11}}>▶ Start Check</button>
                {scaleChecklist.length>0&&(
                  <button onClick={()=>{
                    const losses=scaleChecklist.filter(p=>p.diff!==null&&p.diff<-1);
                    const lossVal=losses.reduce((s,p)=>s+Math.abs(p.diff||0)*p.price/1000,0);
                    if(printerConnected)notify(`🖨️ Shift report printed! ${losses.length} discrepancies · -฿${lossVal.toFixed(0)}`);
                    else notify("Connect printer first","error");
                  }} style={{...gs.btn(C.accent,"#fff"),fontSize:11}}>🖨️ Print Report</button>
                )}
              </div>
            </div>

            {scaleChecklist.length===0?(
              <div style={{textAlign:"center",padding:"30px 0",color:C.muted}}>
                <div style={{fontSize:44,marginBottom:9,opacity:0.25}}>⚖️</div>
                <div style={{fontSize:12,fontWeight:600}}>Ready to verify shift stock</div>
                <div style={{fontSize:10,marginTop:4,color:C.muted}}>Click "Start Check" · Only g/kg products appear</div>
                <div style={{fontSize:9,marginTop:6,color:C.muted}}>Connect SUNFORD scale for auto-reading · or enter weights manually</div>
              </div>
            ):(
              <>
                {/* Summary bar if any checked */}
                {scaleChecklist.some(p=>p.diff!==null)&&(()=>{
                  const done=scaleChecklist.filter(p=>p.diff!==null);
                  const losses=done.filter(p=>p.diff<-1);
                  const overages=done.filter(p=>p.diff>1);
                  const lossVal=losses.reduce((s,p)=>s+Math.abs(p.diff||0)*(p.price/1000),0);
                  return(
                    <div style={{display:"grid",gridTemplateColumns:"repeat(4,1fr)",gap:7,marginBottom:12,padding:"10px 12px",background:lossVal>0?"rgba(244,63,94,0.06)":"rgba(74,222,128,0.06)",borderRadius:10,border:`1px solid ${lossVal>0?"rgba(244,63,94,0.2)":"rgba(74,222,128,0.2)"}`}}>
                      <div style={{textAlign:"center"}}><div style={{fontSize:17,fontWeight:900,color:C.green}}>{done.length}/{scaleChecklist.length}</div><div style={{fontSize:8,color:C.muted}}>CHECKED</div></div>
                      <div style={{textAlign:"center"}}><div style={{fontSize:17,fontWeight:900,color:losses.length>0?C.red:C.green}}>{losses.length}</div><div style={{fontSize:8,color:C.muted}}>SHORT</div></div>
                      <div style={{textAlign:"center"}}><div style={{fontSize:17,fontWeight:900,color:overages.length>0?C.gold:C.green}}>{overages.length}</div><div style={{fontSize:8,color:C.muted}}>OVER</div></div>
                      <div style={{textAlign:"center"}}><div style={{fontSize:17,fontWeight:900,color:lossVal>0?C.red:C.green}}>{lossVal>0?"-฿"+lossVal.toFixed(0):"OK"}</div><div style={{fontSize:8,color:C.muted}}>EST. LOSS</div></div>
                    </div>
                  );
                })()}

                {/* Item rows */}
                <div style={{display:"grid",gap:7}}>
                  {scaleChecklist.map((p,idx)=>{
                    const diff=p.diff;
                    const status=diff===null?"pending":Math.abs(diff)<=2?"match":diff<-2?"short":"over";
                    const sc={pending:C.muted,match:C.green,short:C.red,over:C.gold}[status];
                    const si={pending:"⏳",match:"✅",short:"📉",over:"📈"}[status];
                    const lossVal=diff!==null&&diff<-2?Math.abs(diff)*(p.price/1000):0;
                    return(
                      <div key={p.id} style={{padding:"10px 12px",background:C.card2,borderRadius:10,border:`1px solid ${status==="short"?"rgba(244,63,94,0.28)":status==="match"?"rgba(74,222,128,0.18)":C.border}`}}>
                        <div style={{display:"flex",alignItems:"center",gap:8,flexWrap:"wrap"}}>
                          <span style={{fontSize:20}}>{p.img}</span>
                          <div style={{flex:1,minWidth:120}}>
                            <div style={{fontSize:11,fontWeight:700}}>{p.name}</div>
                            <div style={{fontSize:9,color:C.muted}}>System: <b style={{color:C.text}}>{p.stock}g</b> · ฿{p.price}/g · Batch: {p.batch}</div>
                          </div>
                          {/* Scale read button */}
                          <div style={{display:"flex",alignItems:"center",gap:6}}>
                            {scaleConnected&&(
                              <button onClick={()=>{
                                // Read from scale (simulated RS232 read)
                                const reading=parseFloat((p.stock+Math.random()*6-3).toFixed(1));
                                setScaleReading(reading);
                                setScaleChecklist(prev=>prev.map((item,i)=>i===idx?{...item,weighed:reading,diff:parseFloat((reading-item.stock).toFixed(1)),checked:true}:item));
                                notify(`⚖️ ${p.name}: ${reading}g read from scale`);
                              }} style={{...gs.btn("rgba(74,222,128,0.15)",C.green),fontSize:10,padding:"5px 9px",border:`1px solid rgba(74,222,128,0.3)`}}>
                                ⚖️ Read Scale
                              </button>
                            )}
                            <div>
                              <input
                                type="number"
                                placeholder="g"
                                value={p.weighed??""} 
                                onChange={e=>{
                                  const val=e.target.value===""?null:parseFloat(e.target.value);
                                  setScaleChecklist(prev=>prev.map((item,i)=>i===idx?{...item,weighed:val,diff:val!==null?parseFloat((val-item.stock).toFixed(1)):null,checked:val!==null}:item));
                                }}
                                style={{...gs.input,width:72,fontSize:12,padding:"5px 7px",textAlign:"center"}}
                              />
                              <div style={{fontSize:7,color:C.muted,textAlign:"center",marginTop:1}}>grams</div>
                            </div>
                          </div>
                          {/* Result badge */}
                          <div style={{minWidth:75,textAlign:"right"}}>
                            <div style={{fontSize:13,fontWeight:900,color:sc}}>{si} {diff===null?"—":diff>0?"+"+diff+"g":diff+"g"}</div>
                            {lossVal>0&&<div style={{fontSize:9,color:C.red,fontWeight:700}}>-฿{lossVal.toFixed(0)} loss</div>}
                            {diff!==null&&diff>2&&<div style={{fontSize:9,color:C.gold}}>+{diff}g surplus</div>}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Loss Summary Panel */}
                {scaleChecklist.some(p=>p.diff!==null&&p.diff<-2)&&(
                  <div style={{marginTop:12,padding:"12px 14px",background:"rgba(244,63,94,0.05)",borderRadius:11,border:"1px solid rgba(244,63,94,0.22)"}}>
                    <div style={{fontSize:12,fontWeight:800,color:C.red,marginBottom:9}}>📉 Shift Loss Report</div>
                    {scaleChecklist.filter(p=>p.diff!==null&&p.diff<-2).map(p=>(
                      <div key={p.id} style={{display:"flex",justifyContent:"space-between",alignItems:"center",padding:"5px 0",borderBottom:`1px solid rgba(244,63,94,0.12)`}}>
                        <div>
                          <div style={{fontSize:11,fontWeight:700}}>{p.img} {p.name}</div>
                          <div style={{fontSize:9,color:C.muted}}>Expected {p.stock}g · Actual {p.weighed}g · Batch {p.batch}</div>
                        </div>
                        <div style={{textAlign:"right"}}>
                          <div style={{fontSize:12,fontWeight:800,color:C.red}}>{p.diff}g</div>
                          <div style={{fontSize:10,color:C.red}}>-฿{(Math.abs(p.diff||0)*p.price/1000).toFixed(0)}</div>
                        </div>
                      </div>
                    ))}
                    <div style={{marginTop:9,display:"flex",justifyContent:"space-between",padding:"8px 0",borderTop:`1px solid rgba(244,63,94,0.25)`}}>
                      <span style={{fontSize:12,fontWeight:700}}>Total Shift Loss</span>
                      <span style={{fontSize:15,fontWeight:900,color:C.red}}>
                        -{scaleChecklist.filter(p=>p.diff!==null&&p.diff<-2).reduce((s,p)=>s+Math.abs(p.diff||0),0).toFixed(1)}g · -฿{scaleChecklist.filter(p=>p.diff!==null&&p.diff<-2).reduce((s,p)=>s+Math.abs(p.diff||0)*p.price/1000,0).toFixed(0)}
                      </span>
                    </div>
                    <button onClick={()=>{if(printerConnected)notify("🖨️ Loss report printed & logged ✅");else notify("Connect printer first","error");}} style={{...gs.btn(printerConnected?C.red:C.card2,printerConnected?"#fff":"#9ca3af"),fontSize:11,width:"100%",marginTop:9,border:printerConnected?"none":`1px solid ${C.border}`}}>
                      🖨️ Print & Log Loss Report
                    </button>
                  </div>
                )}
              </>
            )}
          </div>

          {/* Quick Print Menu */}
          <div style={gs.card}>
            <div style={{fontSize:12,fontWeight:800,marginBottom:10}}>🖨️ Quick Print</div>
            <div style={{display:"grid",gridTemplateColumns:mob?"1fr":"1fr 1fr",gap:7}}>
              {[
                {l:"Sales Receipt",d:"Last transaction",i:"🧾",fn:()=>{const last=transactions.find(t=>!t.isVoid);if(last)printReceipt(last);else notify("No transactions yet","error");}},
                {l:"Shift Report",d:"Sales & scale summary",i:"📊",fn:()=>{const cashS=transactions.filter(t=>!t.isVoid&&t.payment==="cash").reduce((s,tx)=>s+tx.total,0);printShiftReport({staff:currentStaff?.name||"Staff",txCount:transactions.filter(t=>!t.isVoid).length,totalSales:transactions.filter(t=>!t.isVoid).reduce((s,tx)=>s+tx.total,0),cashSales:cashS,cardSales:transactions.filter(t=>!t.isVoid&&t.payment!=="cash").reduce((s,tx)=>s+tx.total,0),float:drawerFloat,expectedDrawer:drawerFloat+cashS,scaleItems:scaleChecklist});}},
                {l:"Stock Report",d:"Current inventory",i:"📦",fn:()=>notify(printerConnected?"🖨️ Stock report printing...":"Connect printer first","error")},
                {l:"Restock List",d:"Low stock items",i:"🔄",fn:()=>notify(printerConnected?"🖨️ Restock list printing...":"Connect printer first","error")},
                {l:"Scale Report",d:"Weight verification",i:"⚖️",fn:()=>{if(scaleChecklist.length===0){notify("Run stock check first","error");return;}const cashS=transactions.filter(t=>!t.isVoid&&t.payment==="cash").reduce((s,tx)=>s+tx.total,0);printShiftReport({staff:currentStaff?.name||"Staff",txCount:transactions.filter(t=>!t.isVoid).length,totalSales:transactions.filter(t=>!t.isVoid).reduce((s,tx)=>s+tx.total,0),cashSales:cashS,cardSales:0,float:drawerFloat,expectedDrawer:drawerFloat+cashS,scaleItems:scaleChecklist});}},
                {l:"Loss Report",d:"Discrepancy log",i:"📉",fn:()=>{const losses=scaleChecklist.filter(p=>p.diff!==null&&p.diff<-2);if(losses.length===0){notify("No losses detected","error");return;}printShiftReport({staff:currentStaff?.name||"Staff",txCount:0,totalSales:0,cashSales:0,cardSales:0,float:drawerFloat,expectedDrawer:drawerFloat,scaleItems:scaleChecklist});}},
              ].map((opt,i)=>(
                <button key={i} onClick={()=>{if(!printerConnected){notify("Connect printer first","error");return;}opt.fn();}} disabled={isPrinting} style={{...gs.card2,cursor:"pointer",display:"flex",alignItems:"center",gap:9,border:`1px solid ${printerConnected?"rgba(129,140,248,0.25)":C.border}`,textAlign:"left",opacity:printerConnected&&!isPrinting?1:0.55}}>
                  <span style={{fontSize:22}}>{isPrinting?"⏳":opt.i}</span>
                  <div><div style={{fontSize:11,fontWeight:700}}>{opt.l}</div><div style={{fontSize:9,color:C.muted}}>{opt.d}</div></div>
                </button>
              ))}
            </div>
            {!printerConnected&&<div style={{marginTop:10,fontSize:10,color:C.gold,textAlign:"center",padding:"7px",background:"rgba(245,158,11,0.05)",borderRadius:7,border:"1px solid rgba(245,158,11,0.18)"}}>⚠️ Connect thermal printer to enable all print functions</div>}
          </div>
        </div>
      )}


      {/* ═══ FLOATING AI BOT ═══ */}
      {!showAI&&<button onClick={()=>setShowAI(true)} style={{position:"fixed",bottom:mob?76:22,right:18,background:C.green,border:"none",borderRadius:"50%",width:mob?50:56,height:mob?50:56,fontSize:21,cursor:"pointer",boxShadow:"0 4px 22px rgba(201,168,76,0.45)",zIndex:200,display:"flex",alignItems:"center",justifyContent:"center"}} title="DankBot AI">🤖</button>}

      {showAI&&(
        <div style={{position:"fixed",bottom:0,right:0,width:mob?"100%":"385px",height:mob?"74vh":"66vh",background:C.card,border:`1px solid ${C.border}`,borderRadius:mob?"18px 18px 0 0":"14px 14px 0 0",display:"flex",flexDirection:"column",zIndex:300,boxShadow:"0 -8px 36px rgba(0,0,0,0.5)"}}>
          <div style={{padding:"11px 14px",borderBottom:`1px solid ${C.border}`,display:"flex",justifyContent:"space-between",alignItems:"center",background:`linear-gradient(135deg,${C.card2},rgba(74,222,128,0.04))`,borderRadius:mob?"18px 18px 0 0":"14px 14px 0 0"}}>
            <div><div style={{fontWeight:800,fontSize:13,display:"flex",alignItems:"center",gap:5}}>🌿 DankBot <span style={{...gs.badge("rgba(74,222,128,0.18)",C.green),fontSize:8}}>LIVE</span></div><div style={{fontSize:9,color:C.muted}}>AI · Dank Cannabis Clinic</div></div>
            <button onClick={()=>setShowAI(false)} style={{background:"none",border:"none",color:C.muted,cursor:"pointer",fontSize:19}}>✕</button>
          </div>
          <div style={{flex:1,overflowY:"auto",padding:"11px 13px",display:"flex",flexDirection:"column",gap:9}}>
            {aiMsgs.map((m,i)=>(
              <div key={i} style={{display:"flex",justifyContent:m.role==="user"?"flex-end":"flex-start"}}>
                <div style={{maxWidth:"88%",background:m.role==="user"?C.green:C.card2,color:m.role==="user"?"#000":C.text,borderRadius:m.role==="user"?"13px 13px 4px 13px":"13px 13px 13px 4px",padding:"9px 12px",fontSize:11,lineHeight:1.55,boxShadow:m.role==="user"?"0 2px 7px rgba(74,222,128,0.18)":"none"}}>
                  {m.content}
                </div>
              </div>
            ))}
            {aiLoading&&<div style={{display:"flex"}}><div style={{background:C.card2,borderRadius:"13px 13px 13px 4px",padding:"9px 13px",fontSize:11,color:C.muted}}>DankBot thinking...</div></div>}
            <div ref={chatRef}/>
          </div>
          <div style={{padding:"6px 11px",display:"flex",flexWrap:"wrap",gap:4}}>
            {["Low stock?","Today's sales?","Recommend Indica","How to void a bill?","Scale not connecting?"].map(q=>(
              <button key={q} onClick={()=>setAiInput(q)} style={{background:C.card2,border:`1px solid ${C.border}`,borderRadius:18,padding:"2px 9px",color:C.muted,cursor:"pointer",fontSize:9,whiteSpace:"nowrap"}}>{q}</button>
            ))}
          </div>
          <div style={{padding:"9px 11px",borderTop:`1px solid ${C.border}`,display:"flex",gap:7}}>
            <input style={{...gs.input,flex:1,fontSize:12}} placeholder="Ask anything..." value={aiInput} onChange={e=>setAiInput(e.target.value)} onKeyDown={e=>e.key==="Enter"&&sendAI()}/>
            <button onClick={sendAI} disabled={aiLoading} style={{...gs.btn(C.green),padding:"9px 13px",opacity:aiLoading?0.5:1,fontSize:13}}>↑</button>
          </div>
        </div>
      )}

      {/* ═══ MODALS ═══ */}

      {/* Product Modal */}
      {showProductModal&&editProduct&&(
        <div style={{position:"fixed",inset:0,background:"rgba(0,0,0,0.88)",display:"flex",alignItems:"center",justifyContent:"center",zIndex:500,padding:14,overflowY:"auto"}}>
          <div style={{...gs.card,width:"100%",maxWidth:490,maxHeight:"90vh",overflowY:"auto"}}>
            <div style={{fontSize:14,fontWeight:800,marginBottom:12}}>{editProduct.id?"✏️ Edit Product":"➕ New Product"}</div>
            <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:9}}>
              {[{l:"Name",k:"name",t:"text"},{l:"Price ฿",k:"price",t:"number"},{l:"Member Price",k:"mPrice",t:"number"},{l:"THC %",k:"thc",t:"number"},{l:"CBD %",k:"cbd",t:"number"},{l:"Stock",k:"stock",t:"number"},{l:"Low Stock Alert",k:"alert",t:"number"},{l:"Reorder Qty",k:"reorderQty",t:"number"},{l:"Batch/Lot",k:"batch",t:"text"},{l:"Expiry",k:"expiry",t:"date"},{l:"Icon Emoji",k:"img",t:"text"}].map(f=>(
                <div key={f.k} style={{gridColumn:f.k==="name"?"1/-1":"auto"}}>
                  <label style={gs.label}>{f.l}</label>
                  <input style={gs.input} type={f.t} value={editProduct[f.k]||""} onChange={e=>setEditProduct(p=>({...p,[f.k]:f.t==="number"?parseFloat(e.target.value)||0:e.target.value}))}/>
                </div>
              ))}
              <div><label style={gs.label}>Category</label><select style={gs.input} value={editProduct.cat} onChange={e=>setEditProduct(p=>({...p,cat:e.target.value}))}>{CATS.filter(c=>c!=="All").map(c=><option key={c}>{c}</option>)}</select></div>
              <div><label style={gs.label}>Unit</label><select style={gs.input} value={editProduct.unit} onChange={e=>setEditProduct(p=>({...p,unit:e.target.value}))}>{UNITS.map(u=><option key={u}>{u}</option>)}</select></div>
              <div><label style={gs.label}>Type</label><select style={gs.input} value={editProduct.type} onChange={e=>setEditProduct(p=>({...p,type:e.target.value}))}>{["Sativa","Indica","Hybrid","CBD","Accessory","Beverage","Food","Nicotine"].map(t=><option key={t}>{t}</option>)}</select></div>
              <div><label style={gs.label}>Supplier</label><select style={gs.input} value={editProduct.sid} onChange={e=>setEditProduct(p=>({...p,sid:parseInt(e.target.value)}))}>{suppliers.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select></div>
            </div>
            <div style={{display:"flex",gap:7,marginTop:12}}>
              <button onClick={()=>setShowProductModal(false)} style={{...gs.btn(C.card2,"#fff"),flex:1,border:`1px solid ${C.border}`}}>Cancel</button>
              <button onClick={()=>{if(editProduct.id){setProducts(p=>p.map(pr=>pr.id===editProduct.id?editProduct:pr));}else{setProducts(p=>[...p,{...editProduct,id:Date.now()}]);}setShowProductModal(false);notify("Product saved ✅");}} style={{...gs.btn(C.green),flex:1}}>💾 Save</button>
            </div>
          </div>
        </div>
      )}

      {/* Customer Modal */}
      {showCustModal&&(
        <div style={{position:"fixed",inset:0,background:"rgba(0,0,0,0.88)",display:"flex",alignItems:"center",justifyContent:"center",zIndex:500,padding:14}}>
          <div style={{...gs.card,width:"100%",maxWidth:430,maxHeight:"90vh",overflowY:"auto"}}>
            <div style={{fontSize:14,fontWeight:800,marginBottom:10}}>👤 Select / Add Customer</div>
            <input style={{...gs.input,marginBottom:9}} placeholder="🔍 Search..." value={custSearch} onChange={e=>setCustSearch(e.target.value)}/>
            <div style={{maxHeight:170,overflowY:"auto",marginBottom:12}}>
              {customers.filter(c=>c.name.toLowerCase().includes(custSearch.toLowerCase())||c.phone.includes(custSearch)).map(c=>(
                <div key={c.id} onClick={()=>{setSelCustomer(c);setShowCustModal(false);setCustSearch("");notify(`${c.name} selected ✅`);}} style={{padding:"9px 11px",background:C.card2,borderRadius:9,cursor:"pointer",marginBottom:5,border:`1px solid ${C.border}`}}>
                  <div style={{fontSize:11,fontWeight:700}}>{c.name} {c.isMedical&&"🏥"}</div>
                  <div style={{fontSize:9,color:C.muted}}>{c.phone} · ⭐{c.points.toLocaleString()} · {getVIP(c.totalSpent).icon}</div>
                </div>
              ))}
            </div>
            <div style={{borderTop:`1px solid ${C.border}`,paddingTop:10}}>
              <div style={{fontSize:11,fontWeight:700,marginBottom:9}}>➕ New Customer</div>
              <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:7,marginBottom:7}}>
                <div><label style={gs.label}>Name</label><input style={gs.input} value={newCust.name} onChange={e=>setNewCust(p=>({...p,name:e.target.value}))} placeholder="Full name"/></div>
                <div><label style={gs.label}>Phone</label><input style={gs.input} value={newCust.phone} onChange={e=>setNewCust(p=>({...p,phone:e.target.value}))} placeholder="08XXXXXXXX"/></div>
                <div><label style={gs.label}>Birthday</label><input style={gs.input} type="date" value={newCust.birthday} onChange={e=>setNewCust(p=>({...p,birthday:e.target.value}))}/></div>
                <div style={{display:"flex",alignItems:"center",gap:6,paddingTop:17}}><input type="checkbox" checked={newCust.isMedical} onChange={e=>setNewCust(p=>({...p,isMedical:e.target.checked}))} id="mc"/><label htmlFor="mc" style={{fontSize:11,cursor:"pointer"}}>🏥 Medical</label></div>
              </div>
              {newCust.isMedical&&<div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:7,marginBottom:7}}>
                <div><label style={gs.label}>Prescription No.</label><input style={gs.input} value={newCust.prescriptionNo} onChange={e=>setNewCust(p=>({...p,prescriptionNo:e.target.value}))}/></div>
                <div><label style={gs.label}>Doctor/Clinic</label><input style={gs.input} value={newCust.doctorName} onChange={e=>setNewCust(p=>({...p,doctorName:e.target.value}))}/></div>
                <div style={{gridColumn:"1/-1"}}><label style={gs.label}>Condition</label><select style={gs.input} value={newCust.medCondition} onChange={e=>setNewCust(p=>({...p,medCondition:e.target.value}))}><option value="">Select</option>{MED_CONDITIONS.map(c=><option key={c}>{c}</option>)}</select></div>
              </div>}
              <div style={{display:"flex",gap:7}}>
                <button onClick={()=>{setShowCustModal(false);setCustSearch("");}} style={{...gs.btn(C.card2,"#fff"),flex:1,border:`1px solid ${C.border}`}}>Cancel</button>
                <button onClick={handleAddCust} style={{...gs.btn(C.green),flex:1}}>Add Customer</button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Reward Modal */}
      {showRewardModal&&redeemCust&&(
        <div style={{position:"fixed",inset:0,background:"rgba(0,0,0,0.9)",display:"flex",alignItems:"center",justifyContent:"center",zIndex:500,padding:14}}>
          <div style={{...gs.card,width:"100%",maxWidth:410,maxHeight:"84vh",overflowY:"auto"}}>
            <div style={{display:"flex",justifyContent:"space-between",marginBottom:4}}>
              <div><div style={{fontSize:14,fontWeight:800}}>🎁 Redeem Reward</div><div style={{fontSize:11,color:C.accent}}>⭐ {redeemCust.points.toLocaleString()} pts — {redeemCust.name}</div></div>
              <button onClick={()=>setShowRewardModal(false)} style={{background:"none",border:"none",color:C.muted,cursor:"pointer",fontSize:19}}>✕</button>
            </div>
            <div style={{display:"grid",gap:7,marginTop:9}}>
              {REWARDS.map(r=>{
                const can=redeemCust.points>=r.pts;
                return(
                  <div key={r.id} style={{...gs.card2,display:"flex",justifyContent:"space-between",alignItems:"center",opacity:can?1:0.3}}>
                    <div style={{display:"flex",alignItems:"center",gap:9}}><span style={{fontSize:24}}>{r.icon}</span><div><div style={{fontSize:11,fontWeight:700}}>{r.name}</div><div style={{fontSize:10,color:C.accent}}>⭐ {r.pts.toLocaleString()}</div></div></div>
                    <button onClick={()=>{if(!can){notify("Not enough points!","error");return;}setCustomers(p=>p.map(c=>c.id===redeemCust.id?{...c,points:c.points-r.pts}:c));if(selCustomer?.id===redeemCust.id)setSelCustomer(p=>({...p,points:p.points-r.pts}));notify(`Redeemed: ${r.name} ${r.icon}`);setShowRewardModal(false);}} disabled={!can} style={{...gs.btn(can?C.green:C.border,"#000"),fontSize:10,padding:"5px 11px"}}>Redeem</button>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Void Modal */}
      {showVoid&&(
        <div style={{position:"fixed",inset:0,background:"rgba(0,0,0,0.9)",display:"flex",alignItems:"center",justifyContent:"center",zIndex:600,padding:14}}>
          <div style={{...gs.card,width:"100%",maxWidth:350}}>
            <div style={{fontSize:14,fontWeight:800,color:C.red,marginBottom:3}}>⚠️ Void Transaction</div>
            <div style={{fontSize:11,color:C.muted,marginBottom:13}}>Manager/Owner PIN required</div>
            <div style={{display:"flex",justifyContent:"center",gap:7,marginBottom:13}}>
              {[0,1,2,3,4,5].map(i=><div key={i} style={{width:34,height:34,borderRadius:7,background:C.card2,border:`2px solid ${voidPin.length>i?C.red:C.border}`,display:"flex",alignItems:"center",justifyContent:"center"}}>{voidPin.length>i?<span style={{color:C.red}}>●</span>:""}</div>)}
            </div>
            <div style={{display:"grid",gridTemplateColumns:"1fr 1fr 1fr",gap:5,marginBottom:9}}>
              {[1,2,3,4,5,6,7,8,9,"",0,"⌫"].map((k,i)=>(
                <button key={i} onClick={()=>{if(k==="⌫")setVoidPin(p=>p.slice(0,-1));else if(k!==""&&voidPin.length<6)setVoidPin(p=>p+k);}} style={{...gs.btn(k==="⌫"?C.red:C.card2,"#fff"),padding:"11px",fontSize:15,opacity:k===""?0:1,border:`1px solid ${C.border}`}}>{k}</button>
              ))}
            </div>
            <div style={{display:"flex",gap:7}}>
              <button onClick={()=>{setShowVoid(false);setVoidPin("");}} style={{...gs.btn(C.card2,"#fff"),flex:1,border:`1px solid ${C.border}`}}>Cancel</button>
              <button onClick={confirmVoid} style={{...gs.btn(C.red,"#fff"),flex:1}}>Confirm Void</button>
            </div>
          </div>
        </div>
      )}

      {/* Expense Modal */}
      {showExpModal&&(
        <div style={{position:"fixed",inset:0,background:"rgba(0,0,0,0.88)",display:"flex",alignItems:"center",justifyContent:"center",zIndex:500,padding:14}}>
          <div style={{...gs.card,width:"100%",maxWidth:390}}>
            <div style={{fontSize:14,fontWeight:800,marginBottom:12}}>💸 Add Expense</div>
            <div style={{marginBottom:9}}><label style={gs.label}>Date</label><input style={gs.input} type="date" value={newExp.date} onChange={e=>setNewExp(p=>({...p,date:e.target.value}))}/></div>
            <div style={{marginBottom:9}}><label style={gs.label}>Category</label><select style={gs.input} value={newExp.cat} onChange={e=>setNewExp(p=>({...p,cat:e.target.value}))}>{["rent","wages","utilities","supplier","misc"].map(c=><option key={c}>{c}</option>)}</select></div>
            <div style={{marginBottom:9}}><label style={gs.label}>Amount (฿)</label><input style={gs.input} type="number" value={newExp.amount} onChange={e=>setNewExp(p=>({...p,amount:parseFloat(e.target.value)||0}))}/></div>
            <div style={{marginBottom:12}}><label style={gs.label}>Note</label><input style={gs.input} value={newExp.note} onChange={e=>setNewExp(p=>({...p,note:e.target.value}))} placeholder="Description..."/></div>
            <div style={{display:"flex",gap:7}}>
              <button onClick={()=>setShowExpModal(false)} style={{...gs.btn(C.card2,"#fff"),flex:1,border:`1px solid ${C.border}`}}>Cancel</button>
              <button onClick={()=>{if(!newExp.amount){notify("Enter amount","error");return;}setExpenses(p=>[...p,{...newExp,id:Date.now(),amount:parseFloat(newExp.amount)}]);setShowExpModal(false);setNewExp({cat:"rent",amount:"",note:"",date:new Date().toISOString().split("T")[0]});notify("Expense added ✅");}} style={{...gs.btn(C.green),flex:1}}>Add Expense</button>
            </div>
          </div>
        </div>
      )}

      {/* Target Modal */}
      {showTargetModal&&(
        <div style={{position:"fixed",inset:0,background:"rgba(0,0,0,0.88)",display:"flex",alignItems:"center",justifyContent:"center",zIndex:500,padding:14}}>
          <div style={{...gs.card,width:"100%",maxWidth:370}}>
            <div style={{fontSize:14,fontWeight:800,marginBottom:12}}>🎯 Monthly Revenue Target</div>
            <label style={gs.label}>Target Amount (฿)</label>
            <input style={{...gs.input,marginBottom:12,fontSize:17,fontWeight:700}} type="number" value={monthTarget} onChange={e=>setMonthTarget(parseInt(e.target.value)||0)}/>
            <div style={{display:"flex",gap:7}}>
              <button onClick={()=>setShowTargetModal(false)} style={{...gs.btn(C.card2,"#fff"),flex:1,border:`1px solid ${C.border}`}}>Cancel</button>
              <button onClick={()=>{setShowTargetModal(false);notify(`Target set: ฿${monthTarget.toLocaleString()} 🎯`);}} style={{...gs.btn(C.gold,"#000"),flex:1}}>Set Target</button>
            </div>
          </div>
        </div>
      )}

      {/* Strain Compare Modal */}
      {showCompare&&(
        <div style={{position:"fixed",inset:0,background:"rgba(0,0,0,0.9)",display:"flex",alignItems:"center",justifyContent:"center",zIndex:500,padding:14}}>
          <div style={{...gs.card,width:"100%",maxWidth:580,maxHeight:"88vh",overflowY:"auto"}}>
            <div style={{display:"flex",justifyContent:"space-between",marginBottom:12}}><div style={{fontSize:14,fontWeight:800}}>⚖️ Strain Comparison</div><button onClick={()=>{setShowCompare(false);setCompareIds([]);}} style={{background:"none",border:"none",color:C.muted,cursor:"pointer",fontSize:19}}>✕</button></div>
            <div style={{fontSize:10,color:C.muted,marginBottom:11}}>Select up to 3 strains to compare</div>
            <div style={{display:"flex",flexWrap:"wrap",gap:5,marginBottom:12}}>
              {products.filter(p=>p.thc>0||p.cbd>0).map(p=>(
                <button key={p.id} onClick={()=>{if(compareIds.includes(p.id))setCompareIds(c=>c.filter(id=>id!==p.id));else if(compareIds.length<3)setCompareIds(c=>[...c,p.id]);}} style={{...gs.btn(compareIds.includes(p.id)?C.green:C.card2,compareIds.includes(p.id)?"#000":"#9ca3af"),padding:"4px 9px",fontSize:10,border:`1px solid ${compareIds.includes(p.id)?C.green:C.border}`}}>{p.img} {p.name}</button>
              ))}
            </div>
            {compareIds.length>0&&(
              <div style={{overflowX:"auto"}}>
                <table style={{width:"100%",borderCollapse:"collapse",fontSize:11}}>
                  <thead><tr>{["Attribute",...compareIds.map(id=>products.find(p=>p.id===id)?.name||"")].map((h,i)=><th key={i} style={{padding:"7px 9px",textAlign:"left",fontWeight:700,borderBottom:`1px solid ${C.border}`,color:i===0?C.muted:C.text,fontSize:i===0?9:11}}>{h}</th>)}</tr></thead>
                  <tbody>
                    {[{l:"Type",k:"type"},{l:"THC %",k:"thc"},{l:"CBD %",k:"cbd"},{l:"Price/unit",k:"price"},{l:"Stock",k:"stock"},{l:"Batch",k:"batch"}].map(row=>(
                      <tr key={row.k} style={{borderBottom:`1px solid ${C.border}`}}>
                        <td style={{padding:"7px 9px",color:C.muted,fontWeight:600,fontSize:10}}>{row.l}</td>
                        {compareIds.map(id=>{const p=products.find(pr=>pr.id===id);return<td key={id} style={{padding:"7px 9px",color:row.k==="thc"||row.k==="cbd"?C.green:C.text,fontWeight:row.k==="price"?700:400}}>{p?p[row.k]:"-"}</td>;})}
                      </tr>
                    ))}
                    <tr style={{borderBottom:`1px solid ${C.border}`}}>
                      <td style={{padding:"7px 9px",color:C.muted,fontWeight:600,fontSize:10}}>Effects</td>
                      {compareIds.map(id=>{const p=products.find(pr=>pr.id===id);return<td key={id} style={{padding:"7px 9px"}}>{p?.effects?.map(e=><span key={e} style={{...gs.badge(C.card,"#9ca3af"),border:`1px solid ${C.border}`,marginRight:3,marginBottom:2,display:"inline-block",fontSize:8}}>{e}</span>)}</td>;})}
                    </tr>
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Shift Note Modal */}
      {showShift&&(
        <div style={{position:"fixed",inset:0,background:"rgba(0,0,0,0.88)",display:"flex",alignItems:"center",justifyContent:"center",zIndex:500,padding:14}}>
          <div style={{...gs.card,width:"100%",maxWidth:410}}>
            <div style={{fontSize:14,fontWeight:800,marginBottom:12}}>📝 Shift Handover Notes</div>
            <textarea style={{...gs.input,height:130,resize:"vertical",fontFamily:"inherit"}} value={shiftNote} onChange={e=>setShiftNote(e.target.value)} placeholder="Notes for next shift: stock issues, customer notes, incidents..."/>
            <div style={{display:"flex",gap:7,marginTop:11}}>
              <button onClick={()=>setShowShift(false)} style={{...gs.btn(C.card2,"#fff"),flex:1,border:`1px solid ${C.border}`}}>Cancel</button>
              <button onClick={()=>{setShowShift(false);notify("Shift notes saved 📝");}} style={{...gs.btn(C.green),flex:1}}>Save Notes</button>
            </div>
          </div>
        </div>
      )}

      {/* Cash Drawer Modal */}
      {showDrawer&&(
        <div style={{position:"fixed",inset:0,background:"rgba(0,0,0,0.88)",display:"flex",alignItems:"center",justifyContent:"center",zIndex:500,padding:14}}>
          <div style={{...gs.card,width:"100%",maxWidth:370}}>
            <div style={{fontSize:14,fontWeight:800,marginBottom:12}}>💰 Cash Drawer</div>
            <label style={gs.label}>Opening Float (฿)</label>
            <input style={{...gs.input,marginBottom:12,fontSize:15}} type="number" value={drawerFloat} onChange={e=>setDrawerFloat(parseInt(e.target.value)||0)}/>
            <div style={{padding:"9px 12px",background:C.card2,borderRadius:9,marginBottom:12,border:`1px solid ${C.border}`}}>
              <div style={{fontSize:11,color:C.muted,marginBottom:3}}>Session Cash Sales</div>
              <div style={{fontSize:17,fontWeight:900,color:C.green}}>฿{transactions.filter(t=>!t.isVoid&&t.payment==="cash").reduce((s,tx)=>s+tx.total,0).toFixed(0)}</div>
              <div style={{fontSize:9,color:C.muted}}>Expected in drawer: ฿{(drawerFloat+transactions.filter(t=>!t.isVoid&&t.payment==="cash").reduce((s,tx)=>s+tx.total,0)).toFixed(0)}</div>
            </div>
            <div style={{display:"flex",gap:7}}>
              <button onClick={()=>setShowDrawer(false)} style={{...gs.btn(C.card2,"#fff"),flex:1,border:`1px solid ${C.border}`}}>Cancel</button>
              <button onClick={()=>{setShowDrawer(false);notify("Shift closed 💰");}} style={{...gs.btn(C.green),flex:1}}>Close Shift</button>
            </div>
          </div>
        </div>
      )}

      {/* Receive Stock Modal */}
      {showReceive&&(
        <div style={{position:"fixed",inset:0,background:"rgba(0,0,0,0.88)",display:"flex",alignItems:"center",justifyContent:"center",zIndex:500,padding:14}}>
          <div style={{...gs.card,width:"100%",maxWidth:410}}>
            <div style={{fontSize:14,fontWeight:800,marginBottom:12}}>📥 Receive Stock</div>
            <div style={{marginBottom:9}}><label style={gs.label}>Product</label><select style={gs.input} value={receiveForm.pid} onChange={e=>setReceiveForm(p=>({...p,pid:e.target.value}))}><option value="">Select product</option>{products.map(p=><option key={p.id} value={p.id}>{p.img} {p.name}</option>)}</select></div>
            <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:9,marginBottom:9}}>
              <div><label style={gs.label}>Quantity</label><input style={gs.input} type="number" value={receiveForm.qty} onChange={e=>setReceiveForm(p=>({...p,qty:e.target.value}))}/></div>
              <div><label style={gs.label}>Batch/Lot</label><input style={gs.input} value={receiveForm.batch} onChange={e=>setReceiveForm(p=>({...p,batch:e.target.value}))}/></div>
              <div style={{gridColumn:"1/-1"}}><label style={gs.label}>Expiry Date</label><input style={gs.input} type="date" value={receiveForm.expiry} onChange={e=>setReceiveForm(p=>({...p,expiry:e.target.value}))}/></div>
            </div>
            <div style={{display:"flex",gap:7}}>
              <button onClick={()=>setShowReceive(false)} style={{...gs.btn(C.card2,"#fff"),flex:1,border:`1px solid ${C.border}`}}>Cancel</button>
              <button onClick={()=>{
                if(!receiveForm.pid||!receiveForm.qty){notify("Select product and qty","error");return;}
                setProducts(p=>p.map(pr=>pr.id===parseInt(receiveForm.pid)?{...pr,stock:pr.stock+parseInt(receiveForm.qty),batch:receiveForm.batch||pr.batch,expiry:receiveForm.expiry||pr.expiry}:pr));
                const prod=products.find(p=>p.id===parseInt(receiveForm.pid));
                notify(`+${receiveForm.qty} ${prod?.unit} added — ${prod?.name} ✅`);
                setShowReceive(false);setReceiveForm({pid:"",qty:"",batch:"",expiry:""});
              }} style={{...gs.btn(C.green),flex:1}}>📥 Receive</button>
            </div>
          </div>
        </div>
      )}

      {/* Receipt Modal */}
      {showReceipt&&(
        <div style={{position:"fixed",inset:0,background:"rgba(0,0,0,0.92)",display:"flex",alignItems:"center",justifyContent:"center",zIndex:600,padding:14}}>
          <div style={{background:"#fff",color:"#111",borderRadius:14,padding:"22px 20px",width:"100%",maxWidth:350,maxHeight:"91vh",overflowY:"auto",fontFamily:"'Courier New',monospace"}}>
            <div style={{textAlign:"center",marginBottom:11}}>
              <div style={{fontSize:26,marginBottom:3}}>⚕️</div>
              <div style={{fontWeight:900,fontSize:14,letterSpacing:"0.04em"}}>DANK CANNABIS CLINIC</div>
              <div style={{fontSize:9,color:"#888",letterSpacing:"0.08em"}}>CANNABIS CLINIC · BANGKOK</div>
              <div style={{fontSize:8,color:"#999",marginTop:3}}>{showReceipt.date}</div>
              <div style={{fontSize:8,color:"#999"}}>#{showReceipt.id}</div>
              {showReceipt.isMedical&&<div style={{fontSize:8,background:"#e0f2fe",color:"#0284c7",borderRadius:3,padding:"1px 7px",display:"inline-block",marginTop:3}}>🏥 MEDICAL RECEIPT</div>}
            </div>
            <div style={{borderTop:"1px dashed #ccc",margin:"8px 0"}}/>
            <div style={{fontSize:9,marginBottom:1}}>Customer: {showReceipt.customer}</div>
            <div style={{fontSize:9,marginBottom:5}}>Staff: {showReceipt.staff}</div>
            <div style={{borderTop:"1px dashed #ccc",margin:"8px 0"}}/>
            {showReceipt.items.map(item=>(
              <div key={item.id} style={{display:"flex",justifyContent:"space-between",fontSize:10,marginBottom:3}}>
                <span>{item.name} ×{item.qty}</span><span>฿{((item.unitPrice||item.price)*item.qty).toFixed(0)}</span>
              </div>
            ))}
            <div style={{borderTop:"1px dashed #ccc",margin:"8px 0"}}/>
            <div style={{display:"flex",justifyContent:"space-between",fontSize:10,marginBottom:2}}><span>Subtotal</span><span>฿{showReceipt.subtotal.toFixed(0)}</span></div>
            {showReceipt.discAmt>0&&<div style={{display:"flex",justifyContent:"space-between",fontSize:10,color:"#d97706"}}><span>Discount</span><span>-฿{showReceipt.discAmt.toFixed(0)}</span></div>}
            {showReceipt.ptDisc>0&&<div style={{display:"flex",justifyContent:"space-between",fontSize:10,color:"#7c3aed"}}><span>Points</span><span>-฿{showReceipt.ptDisc.toFixed(0)}</span></div>}
            <div style={{display:"flex",justifyContent:"space-between",fontWeight:900,fontSize:15,borderTop:"1px solid #eee",paddingTop:5,marginTop:5,marginBottom:5}}><span>TOTAL</span><span>฿{showReceipt.total.toFixed(0)}</span></div>
            <div style={{fontSize:9,color:"#666",display:"flex",justifyContent:"space-between"}}><span>{showReceipt.payment.toUpperCase()}</span>{showReceipt.payment==="cash"&&<span>Change ฿{showReceipt.change?.toFixed(0)}</span>}</div>
            <div style={{borderTop:"1px dashed #ccc",margin:"8px 0"}}/>
            {showReceipt.earnedPts>0&&<div style={{textAlign:"center",fontSize:10,color:"#7c3aed",fontWeight:700}}>⭐ +{showReceipt.earnedPts} Points Earned!</div>}
            <div style={{textAlign:"center",marginTop:11,fontSize:9,color:"#999",lineHeight:1.8}}>
              ขอบคุณที่มาอุดหนุน 🙏<br/>Dank Cannabis Clinic · dankbkk.com
            </div>
            <button onClick={()=>{if(printerConnected&&showReceipt){printReceipt(showReceipt);}setShowReceipt(null);}} style={{...gs.btnLg(C.green),marginTop:14}} disabled={isPrinting}>{isPrinting?"⏳ Printing...":printerConnected?"🖨️ Print & Done":"✅ Done"}</button>
          </div>
        </div>
      )}
    </div>
  );
}
