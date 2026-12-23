const keys =
  'Aql And Scl Ara Lib Cet Ari Sct Pyx Boo Cae Cha Cnc Cap Car Cas Cen Cep Com CVn Aur Col Cir Crt CrA CrB Crv Cru Cyg Del Dor Dra Nor Eri Sge For Gem Cam CMa UMa Gru Her Hor Hya Hyi Ind Lac Mon Lep Leo Lup Lyn Lyr Ant Mic Mus Oct Aps Oph Ori Pav Peg Pic Per Equ CMi LMi Vul UMi Phe Psc PsA Vol Pup Ret Sgr Sco Ser Sex Men Tau Tel Tuc Tri Tra Aqr Vir Vel'.split(
    ' ',
  )
const cn =
  '天鹰 仙女 玉夫 天坛 天秤 鲸鱼 白羊 盾牌 罗盘 牧夫 雕具 蝘蜓 巨蟹 摩羯 船底 仙后 半人马 仙王 后发 猎犬 御夫 天鸽 圆规 巨爵 南冕 北冕 乌鸦 南十字 天鹅 海豚 剑鱼 天龙 矩尺 波江 天箭 天炉 双子 鹿豹 大犬 大熊 天鹤 武仙 时钟 长蛇 水蛇 印第安 蝎虎 麒麟 天兔 狮子 豺狼 天猫 天琴 唧筒 显微镜 苍蝇 南极 天堂鸟 蛇夫 猎户 孔雀 飞马 绘架 英仙 小马 小犬 小狮 狐狸 小熊 凤凰 双鱼 南鱼 飞鱼 船尾 网罟 人马 天蝎 巨蛇 六分仪 山案 金牛 望远镜 杜鹃 三角 南三角 宝瓶 室女 船帆'.split(
    ' ',
  )
export const modernNames: Record<string, string> = Object.fromEntries(
  keys.map((k, i) => [k, cn[i] + '座']),
)

modernNames.TrA = modernNames.Tra
