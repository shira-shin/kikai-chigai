// 派遣記録：依頼主のひとこと／KAI-7 の所感。適合率は派遣元の見積もり
export const CAMPAIGN = [['excavator', 'tomato'], ['forklift', 'laundry'], ['drone', 'soil'], ['car', 'laundry'], ['forklift', 'prune'], ['drone', 'tomato'], ['excavator', 'laundry'], ['car', 'prune'], ['excavator', 'soil'], ['forklift', 'soil'], ['drone', 'prune'], ['excavator', 'prune'], ['forklift', 'tomato'], ['car', 'soil'], ['drone', 'laundry'], ['car', 'tomato']];
export const FIT = { excavator: { tomato: 4, soil: 93, laundry: 11, prune: 18 }, forklift: { tomato: 5, soil: 9, laundry: 71, prune: 12 }, car: { tomato: 1, soil: 3, laundry: 8, prune: 14 }, drone: { tomato: 16, soil: 6, laundry: 2, prune: 23 } };
export const LINES = {
  'excavator/tomato': ['収穫ロボットが修理中なので、裏の重機に入れておきました。', '体重 2,980kg。相手は 160g。'],
  'excavator/soil': ['ショベルカーなら一杯で終わるでしょ。', '初めて体と仕事が合った。花壇のほうが小さい。'],
  'excavator/laundry': ['玄関から入らなかったので、壁を外して入れました。', '天井まで 3.3m。ブームは 4m 近く上がる。'],
  'excavator/prune': ['枝切りばさみは無いです。その先っぽで。', '先っぽは幅 50cm ある。'],
  'forklift/tomato': ['箱を持ち上げるの得意でしょう。実もいっしょに採ってください。', '指は 2本。長さ 1.07m、鉄製。'],
  'forklift/soil': ['すくって、運んで、あけるだけです。', 'すくう面が無い。爪と爪の間が 36cm あいている。'],
  'forklift/laundry': ['パレットに載せてあります。あとは押し込んでください。', '後輪が切れる車だ。前より尻に気をつける。'],
  'forklift/prune': ['高いところに届くと聞いて。', '持ち上げる力は 2.5トン。折るのに要るのは 5kg くらい。'],
  'car/tomato': ['軽トラが出払ってるので、乗用車で。', '手が無い。窓も自分では開けられない。'],
  'car/soil': ['押せばいけます。', '最低地上高 19cm。花壇の縁は 32cm。'],
  'car/laundry': ['ロープは積んであります。', '居間でバックするのは初めてだ。'],
  'car/prune': ['枝にロープを掛けて引っ張ってください。', '後ろのフックで引く。後ろは見えない。'],
  'drone/tomato': ['上から採ればいいと思います。', '吹き下ろしで実が揺れる。揺らしているのは私だ。'],
  'drone/soil': ['飛べるんだから、芝生も踏まないし。', '一度に持てるのは 20kg まで。電池は 10分もたない。'],
  'drone/laundry': ['吊って運んでください。', '洗濯機 42kg。私の余力は 18kg。'],
  'drone/prune': ['高い枝はお任せします。', '折れた瞬間、引いていた力のぶんだけ跳ね上がる。'],
};
export const REACT = {
  crush: ['つぶした。', '力を入れすぎた。', '今のは出荷できない。'], unripe: ['青いのが落ちた。', 'まだ早い実だった。'], wall: ['壁に当てた。', '石こうボードは 12.5mm しかない。'],
  dent: ['外板がへこんだ。', '洗濯機の角をぶつけた。'], break: ['割れた。', '弁償の対象になる。', '今のは私の物ではない。'], deadbranch: ['枯れ枝、1本。', '乾いた音がした。枯れ枝だ。'], goodbranch: ['葉が付いていた。違う枝だ。', '来年の実を減らした。'],
  flip: ['横転した。自力では起きられない。B で起こしてもらう。'], idle: ['仕様書に、この用途の記載は無い。', '次の体は選べるのだろうか。', '前の体には指があった。', '「何にでも入れられます」と書いたのは営業部だ。', '誰も急いではいないらしい。'],
};
export const REVIEW = { 優: '助かりました。次もこの機械でお願いします。', 良: 'だいたい片付きました。直すところは直しておいてください。', 可: '終わったことにします。請求書を送ります。', 不可: '別の業者に頼みました。' };
