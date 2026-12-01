/* 制作: dizz。自動生成: tools/extract_engine.py（kenshu.html から抜き出し）。手で直さないこと。 */
let S={},R=null;                       /* S=入力値（案件データ）、R=calc()の結果 */
const v=id=>parseFloat(S[id])||0;      /* 研修版は画面の入力欄から読むが、ゲーム版は S から読む */
const sv=id=>S[id]==null?"":S[id];
const yen=n=>(n<0?"△":"")+Math.abs(Math.round(n*10)/10).toLocaleString()+"万円";
const FIELDS={i_salary:"給与所得",i_biz:"事業所得",i_realty:"不動産所得",i_landint:"土地取得借入金利子",i_villa:"別荘等の赤字",i_misc:"雑所得",i_misc_a:"雑所得の内訳A（益）",i_misc_b:"雑所得の内訳B（損）",i_int:"利子所得",i_cshort:"総合譲渡（短期）",i_clong:"総合譲渡（長期）",i_golf:"ゴルフ会員権等の赤字",i_onetime:"一時所得",i_forest:"山林所得",i_retire:"退職所得",s_listed:"上場株式等 譲渡損益",s_listed_a:"内訳A 銘柄甲",s_listed_b:"内訳B 銘柄乙",s_div:"上場株式等 配当",s_divmode:"配当の課税方式",s_account:"口座種別",s_file:"確定申告",s_unlisted:"非上場株式等 譲渡損益",s_unldiv:"非上場株式の配当",s_major:"大口株主",r_long:"土地建物 長期譲渡",r_short:"土地建物 短期譲渡",r_home:"居住用財産の特例",f_fut:"先物取引",c_stock:"繰越（上場株式等）",c_fut:"繰越（先物）",c_pure:"繰越（純損失）",c_blue:"申告の種類",c_cont:"連続申告",d_ded:"所得控除合計"};
const DISP={s_divmode:{separate:"申告分離課税",total:"総合課税",none:"申告不要"},s_account:{tokutei_gen:"特定口座（源泉あり）",tokutei_nogen:"特定口座（源泉なし）",ippan:"一般口座",nisa:"NISA口座"},s_file:{y:"する",n:"しない"},s_major:{n:"いいえ",y:"はい"},r_home:{none:"該当しない",yes:"該当する"},c_blue:{y:"青色申告",n:"白色申告"},c_cont:{y:"継続",n:"欠年あり"}};
const DEF={i_salary:0,i_biz:0,i_realty:0,i_landint:0,i_villa:0,i_misc:0,i_misc_a:0,i_misc_b:0,i_int:0,i_cshort:0,i_clong:0,i_golf:0,i_onetime:0,i_forest:0,i_retire:0,s_listed:0,s_listed_a:0,s_listed_b:0,s_div:0,s_divmode:"separate",s_account:"tokutei_gen",s_file:"y",s_unlisted:0,s_unldiv:0,s_major:"n",r_long:0,r_short:0,r_home:"none",f_fut:0,c_stock:0,c_fut:0,c_pure:0,c_blue:"y",c_cont:"y",d_ded:100};
const INGRP=[
{t:"経常所得グループ",f:["i_salary","i_biz","i_realty","i_landint","i_villa","i_misc","i_misc_a","i_misc_b","i_int"]},
{t:"譲渡・一時グループ（2分の1前）",f:["i_cshort","i_clong","i_golf","i_onetime"]},
{t:"分離課税（山林・退職）",f:["i_forest","i_retire"]},
{t:"上場株式等・配当",f:["s_listed","s_listed_a","s_listed_b","s_div","s_divmode","s_account","s_file","s_unlisted","s_unldiv","s_major"]},
{t:"土地建物・先物",f:["r_long","r_short","r_home","f_fut"]},
{t:"繰越損失・申告要件",f:["c_stock","c_fut","c_pure","c_blue","c_cont","d_ded"]}];
const SELF=["s_divmode","s_account","s_file","s_major","r_home","c_blue","c_cont"];
const FORMS=[
{i:"総所得金額",f:"確定申告書 第一表",n:"山林所得・退職所得は含めません。"},
{i:"分離課税の所得",f:"確定申告書 第三表",n:"区分ごとに欄が分かれています。総合課税の欄に混ぜないよう注意します。"},
{i:"損益通算の過程",f:"損益の通算の計算書",n:"通算前・第1次・第2次・第3次の各段階を記載します。"},
{i:"株式等の譲渡",f:"株式等に係る譲渡所得等の金額の計算明細書",n:"上場と一般（非上場）は別の欄になります。"},
{i:"上場株式等の繰越損失",f:"上場株式等に係る譲渡損失の損益通算及び繰越控除用の付表",n:"毎年の添付が必要です。"},
{i:"先物取引の繰越損失",f:"先物取引に係る雑所得等の計算明細書・繰越用の付表",n:"株式等とは別に管理します。"},
{i:"純損失の繰越（青色）",f:"確定申告書 第四表（損失申告用）",n:"翌年以後にくり越す金額を記載します。"},
{i:"居住用財産の譲渡損失",f:"譲渡所得の内訳書・特例適用の計算明細書",n:"要件を満たすことを示す書類の添付が必要です。"}];
const STEPDEF=[{nm:"前提の確認",aim:"課税方式・申告・口座を確かめます"},{nm:"赤字の仕分け",aim:"引ける赤字かを見分けます"},{nm:"分離課税の通算",aim:"同じグループの中だけで相殺します"},{nm:"総合課税の通算",aim:"第1次・第2次・第3次の順に進めます"},{nm:"繰越控除",aim:"当年の通算を終えた後に引きます"},{nm:"課税標準の確定",aim:"所得控除を引いて確定します"}];
const QUIZ={
1:{q:"この案件の配当は、株式の譲渡損失と相殺できるでしょうか。",o:[["y","相殺できる"],["n","相殺できない"],["?","わからない"]],a:()=>(R.dm==="separate"&&R.g.file&&!R.nisa&&R.g.div>0&&R.listed<0)?"y":"n",sk:g=>(g.div===0&&g.listed===0)},
2:{q:"この案件の赤字は、他の所得から差し引ける種類の赤字でしょうか。",o:[["y","差し引ける"],["p","一部だけ差し引ける"],["n","差し引けない"],["?","わからない"]],a:()=>{const g=R.g;const ex=(g.realty<0&&(g.landint+g.villa)>0)||((g.cshort+g.clong)<0&&g.golf>0);const ng=(g.misc<0)||(g.onetime<0);const ok=(g.biz<0)||(g.realty<0)||((g.cshort+g.clong)<0)||(g.forest<0);if(ex)return"p";if(ng&&!ok)return"n";if(ok)return"y";return"n";},sk:g=>!(g.biz<0||g.realty<0||(g.cshort+g.clong)<0||g.forest<0||g.misc<0||g.onetime<0)},
3:{q:"分離課税の所得は、グループをまたいで相殺できるでしょうか。",o:[["y","できる"],["n","できない"],["?","わからない"]],a:()=>"n",sk:g=>!(g.listed!==0||g.unlisted!==0||g.rlong!==0||g.rshort!==0||g.fut!==0)},
4:{q:"総合譲渡の赤字は、第1次通算でどの所得から差し引くでしょうか。",o:[["k","経常所得（給与・事業など）"],["i","一時所得"],["?","わからない"]],a:()=>"i",sk:g=>!((g.cshort+g.clong)<0)},
5:{q:"過去の繰越損失は、当年の通算の前と後、どちらで引くでしょうか。",o:[["b","通算の前"],["a","通算の後"],["?","わからない"]],a:()=>"a",sk:g=>!(g.cstock>0||g.cfut>0||g.cpure>0)},
6:{q:"所得控除は、総合課税と分離課税のどちらから先に引くでしょうか。",o:[["t","総合課税から先"],["s","分離課税から先"],["?","わからない"]],a:()=>"t",sk:()=>false}};
const QEXP={
1:"配当が株式の譲渡損失と相殺できるのは、申告分離課税を選び、かつ確定申告をする場合だけです。総合課税や申告不要を選ぶと相殺できません。NISA口座の損失はそもそも税務上なかったものとして扱われます。",
2:"差し引ける赤字は原則として不動産・事業・譲渡・山林の4つです。雑所得や一時所得の赤字は対象外です。また不動産の赤字のうち土地等取得の借入金利子に相当する部分、総合譲渡の赤字のうち生活に通常必要でない資産に係る部分は差し引けません。",
3:"分離課税は区分ごとに独立して計算します。上場株式等、一般株式等、土地建物、先物取引はそれぞれ別のグループで、互いに相殺できません。例外は、居住用財産の譲渡損失の特例に該当する場合と、上場株式等の譲渡損失を、申告分離を選んだ上場株式等の配当等から引く場合（前提の確認項目）です。",
4:"譲渡所得の赤字は、同じグループに属する一時所得から先に差し引きます。譲渡所得と一時所得はいずれも臨時的・偶発的な所得であり、同じ性質のもの同士を先に相殺するという考え方によるものです。引ききれない場合に経常所得グループへ移ります。",
5:"繰越控除は当年の損益通算をすべて終えた後に行います。順序を逆にすると、当年の損失を使い切る前に過去の損失を消費してしまい、くり越せる額が減るおそれがあります。",
6:"所得控除は総所得金額から先に差し引き、引ききれない分を分離課税の所得から差し引きます。累進税率が適用される総合課税から先に引く方が、納税者に有利となる場合が多いという考え方によるものです。"};
const CASES={
"01 事業赤字と給与の通算":{grp:"基本",cl:{nm:"Aさん　42歳　会社員（兼業で物販）",fm:"配偶者・子1人",st:"給与のほか副業で物販事業を営み、当年は仕入過多と広告費の増加により事業が赤字となりました。青色申告の承認を受けています。",rs:"事業の赤字を給与から差し引けるか確認したいとのご相談です。",in:"事業所得の赤字が損益通算の対象になるか確認し、第1次通算で経常所得グループから差し引くこと。残額があれば純損失の繰越の可否を判定すること。"},d:{i_salary:500,i_biz:-100,c_blue:"y"}},
"02 株式譲渡損と配当（分離選択）":{grp:"基本",cmp:"A",cl:{nm:"Bさん　55歳　会社員",fm:"配偶者（パート勤務）",st:"特定口座（源泉徴収あり）で上場株式を売買し、当年は譲渡損失が生じた一方、保有銘柄から配当を受けています。",rs:"損失と配当を相殺できるか確認したいとのご相談です。",in:"配当について申告分離課税を選択し、譲渡損失との損益通算を行うこと。残る損失は繰越の対象として処理すること。"},d:{i_salary:500,s_listed:-100,s_div:30,s_divmode:"separate",s_file:"y"}},
"03 同一数値で総合課税を選択":{grp:"基本",cmp:"A",cl:{nm:"Bさん／比較用　55歳　会社員",fm:"配偶者（パート勤務）",st:"案件02と同一の数値です。配当について総合課税を選択した場合を比較します。",rs:"配当控除を使った方が有利ではないかとのご質問です。",in:"配当を総合課税として処理した場合の損益通算の可否を判定し、案件02と結果を比較すること。"},d:{i_salary:500,s_listed:-100,s_div:30,s_divmode:"total",s_file:"y"}},
"04 同一数値で申告不要を選択":{grp:"基本",cmp:"A",cl:{nm:"Bさん／比較用　55歳　会社員",fm:"配偶者（パート勤務）",st:"案件02と同一の数値です。配当について申告不要制度を選択した場合を比較します。",rs:"配偶者の扶養判定への影響を避けたいとのご要望です。",in:"申告不要制度を選択した場合、損益通算・繰越控除・配当控除がいずれも適用できないことを確認すること。"},d:{i_salary:500,s_listed:-100,s_div:30,s_divmode:"none",s_file:"y"}},
"05 NISA口座内の損失":{grp:"基本",cl:{nm:"Cさん　34歳　会社員",fm:"単身",st:"NISA口座のみで投資信託・上場株式を購入し、当年に一部を売却して損失が生じました。課税口座は保有していません。",rs:"損失が出たので確定申告をすれば税金が戻るのではないかとのご相談です。",in:"NISA口座内の損失の取扱いを確認し、申告による通算・繰越ができない旨をご本人に説明できるよう根拠を整理すること。"},d:{i_salary:500,s_listed:-120,s_div:20,s_account:"nisa",s_file:"y"}},
"06 不動産赤字と土地取得借入金利子":{grp:"基本",cl:{nm:"Dさん　58歳　会社員・不動産賃貸",fm:"配偶者・子2人",st:"3年前に土地を借入金で取得しアパートを建築、当年は修繕費と空室により不動産所得が赤字です。借入金利子のうち土地取得に対応する部分があります。",rs:"不動産の赤字を給与と通算して還付を受けたいとのご相談です。",in:"不動産所得の赤字のうち土地等取得のための負債利子に相当する部分を除外し、残額のみを通算すること。除外額の計算根拠を明示すること。"},d:{i_salary:600,i_realty:-150,i_landint:60}},
"07 土地建物の譲渡損（特例非該当）":{grp:"基本",cl:{nm:"Eさん　61歳　会社員",fm:"配偶者",st:"相続で取得した郊外の土地を売却しましたが取得費を下回り譲渡損失が生じました。居住用ではありません。",rs:"売却で損が出たため給与と通算できるかとのご相談です。",in:"土地建物等の譲渡損失は他の所得と通算できないことを確認し、居住用財産の特例に該当しない理由を記録すること。"},d:{i_salary:600,r_long:-300,r_home:"none"}},
"08 居住用財産の譲渡損失特例":{grp:"基本",cl:{nm:"Fさん　47歳　会社員",fm:"配偶者・子2人",st:"居住していた自宅を住宅ローン残債のある状態で売却し譲渡損失が生じました。居住期間・ローン残高等の要件を満たす見込みです。",rs:"自宅売却の損失を給与と通算できると聞いたため確認したいとのご相談です。",in:"特例の該当を前提に総合課税の所得と通算すること。適用期限があるため対象年分で措置が継続しているか必ず確認すること。"},d:{i_salary:600,r_long:-300,r_home:"yes"}},
"09 繰越控除の適用":{grp:"基本",cmp:"B",cl:{nm:"Gさん　49歳　自営業（青色）",fm:"配偶者",st:"前年に上場株式の譲渡損失150万円が生じ、申告書に記載して繰越の手続を行いました。当年は譲渡益と配当が生じています。",rs:"前年の損失を当年の利益から差し引けるかとのご相談です。",in:"当年の通算を終えた後に繰越損失を充当すること。連続申告の要件を確認し、控除後の残額を翌年繰越として記録すること。"},d:{i_salary:400,s_listed:60,s_div:40,s_divmode:"separate",c_stock:150,c_cont:"y",s_file:"y"}},
"10 連続申告に欠年あり":{grp:"基本",cmp:"B",cl:{nm:"Hさん　52歳　会社員",fm:"配偶者・子1人",st:"3年前に上場株式の譲渡損失150万円が生じ申告しましたが、翌年は取引がなく確定申告を行いませんでした。当年は譲渡益と配当が生じています。",rs:"過去の損失を当年の利益から差し引きたいとのご相談です。",in:"繰越控除の連続申告要件を照合すること。要件を欠く場合は控除せず、理由を記録して税理士に報告すること。"},d:{i_salary:400,s_listed:60,s_div:40,s_divmode:"separate",c_stock:150,c_cont:"n",s_file:"y"}},
"11 ゴルフ会員権の譲渡損":{grp:"応用",cl:{nm:"Iさん　63歳　会社役員",fm:"配偶者",st:"長年保有していたゴルフ会員権を売却し、取得価額を下回ったため譲渡損失が生じました。所有期間は5年を超えています。",rs:"会員権の売却損を役員報酬と通算できるかとのご相談です。",in:"生活に通常必要でない資産の譲渡損失として通算対象外となる部分を除外すること。除外の根拠を説明できるよう整理すること。"},d:{i_salary:500,i_clong:-80,i_golf:80}},
"12 総合譲渡赤字と一時所得":{grp:"応用",cl:{nm:"Jさん　45歳　会社員",fm:"配偶者・子1人",st:"事業用でない機械（所有期間3年）を売却して譲渡損失が生じた一方、満期保険金により一時所得が生じています。一時所得は特別控除後・2分の1前の金額です。",rs:"損失と一時所得をどう整理するかのご確認依頼です。",in:"第1次通算で総合譲渡の赤字を一時所得から差し引き、引ききれない額を第2次通算で経常所得グループへ回すこと。2分の1の算入は通算の後に行うこと。"},d:{i_salary:500,i_cshort:-120,i_onetime:80}},
"13 先物取引の損失と繰越":{grp:"応用",cl:{nm:"Kさん　38歳　会社員",fm:"単身",st:"商品先物・株価指数先物の取引を行い当年は損失が生じました。前年にも損失があり繰越の手続を行っています。",rs:"先物の損失を株式の利益や給与と通算できるかとのご相談です。",in:"先物取引の損失は先物グループ内のみの通算であることを確認すること。前年繰越分は当年の先物所得の範囲で控除し、残額は翌年繰越とすること。"},d:{i_salary:500,f_fut:-90,c_fut:50,s_file:"y"}},
"14 非上場株と上場株の併存":{grp:"応用",cl:{nm:"Lさん　57歳　会社員（同族会社株式を保有）",fm:"配偶者・子2人",st:"上場株式の売却で損失が生じた一方、親族が経営する非上場会社の株式を一部譲渡して利益が生じました。同社から配当も受けています。",rs:"上場株の損失を非上場株の利益と相殺できるかとのご相談です。",in:"上場株式等と一般株式等は別区分であり相互に通算できないことを確認すること。非上場株式の配当の課税方式も併せて整理すること。"},d:{i_salary:500,s_listed:-100,s_unlisted:80,s_unldiv:30,s_file:"y"}},
"15 大口株主の配当":{grp:"応用",cl:{nm:"Mさん　66歳　会社役員（上場会社の大株主）",fm:"配偶者",st:"上場会社の発行済株式の一定割合以上を保有し多額の配当を受けています。別途、上場株式の売却で損失が生じました。",rs:"配当を申告分離課税として譲渡損失と相殺したいとのご要望です。",in:"大口株主の該当を確認し、申告分離課税を選択できないことを判定すること。ご要望に沿えない理由を説明できるよう根拠を整理すること。"},d:{i_salary:500,s_div:200,s_major:"y",s_divmode:"separate",s_listed:-50,s_file:"y"}},
"16 事業大幅赤字と純損失繰越（青色）":{grp:"応用",cmp:"C",cl:{nm:"Nさん　41歳　個人事業主（青色）",fm:"配偶者（専従者）",st:"主要取引先の撤退により売上が激減し、設備の処分損も加わって事業が大幅赤字となりました。給与は年途中までの勤務分のみです。",rs:"赤字が大きく当年では引ききれないため来年以降の取扱いを確認したいとのご相談です。",in:"通算しきれない赤字を純損失として繰越処理すること。青色申告の承認状況と翌年以後の連続申告の必要性をご本人に案内すること。"},d:{i_salary:200,i_biz:-500,c_blue:"y"}},
"17 同一数値で白色申告":{grp:"応用",cmp:"C",cl:{nm:"Nさん／比較用　41歳　個人事業主（白色）",fm:"配偶者",st:"案件16と同一の数値です。青色申告の承認を受けていない場合を比較します。",rs:"青色申告にしておくべきだったかとのご質問です。",in:"白色申告の場合に純損失の繰越が原則認められないことを確認し、案件16との差額を示せるよう整理すること。"},d:{i_salary:200,i_biz:-500,c_blue:"n"}},
"18 複数銘柄の内部通算":{grp:"追加論点",cl:{nm:"Oさん　50歳　会社員",fm:"配偶者",st:"一般口座で複数銘柄を売買しました。銘柄甲で利益、銘柄乙で損失が生じています。",rs:"損の出た銘柄だけを申告して大きくくり越せないかとのご相談です。",in:"同一年の上場株式等の譲渡益と譲渡損は内部通算が必要であることを確認すること。銘柄を選んで申告することはできない旨を説明できるよう整理すること。"},d:{i_salary:500,s_listed_a:80,s_listed_b:-130,s_listed:-50,s_div:20,s_divmode:"separate",s_account:"ippan",s_file:"y"}},
"19 雑所得内の内部通算":{grp:"追加論点",cl:{nm:"Pさん　36歳　会社員（副業あり）",fm:"単身",st:"副業のアフィリエイト収入で利益が出た一方、暗号資産の売却で損失が生じました。いずれも雑所得に区分されるものです。",rs:"暗号資産の損失を給与から差し引けるかとのご相談です。",in:"雑所得内の内部通算を行った後、残った赤字が損益通算の対象外であることを確認すること。切り捨てとなる理由を説明できるよう整理すること。"},d:{i_salary:450,i_misc_a:40,i_misc_b:-90,i_misc:-50}},
"20 所得控除が総合課税を超える場合":{grp:"追加論点",cl:{nm:"Qさん　68歳　年金受給者",fm:"配偶者",st:"公的年金等の雑所得が少額で、医療費控除・社会保険料控除などの所得控除が多額です。当年に上場株式を売却して譲渡益が生じました。",rs:"所得控除が引ききれない場合にどうなるかとのご相談です。",in:"所得控除を総所得金額から先に充当し、引ききれない額を分離課税の所得から控除すること。充当の順序を明示すること。"},d:{i_misc:60,s_listed:200,s_div:10,s_divmode:"separate",s_file:"y",d_ded:150}},
"21 退職金を受けた年の事業赤字":{grp:"追加論点",cl:{nm:"Rさん　60歳　元会社員・個人事業主（青色）",fm:"配偶者",st:"定年退職により退職金を受け取り、同年に開業した事業が初年度赤字となりました。給与は年途中までの勤務分です。",rs:"事業の赤字を退職金から差し引けるかとのご相談です。",in:"第1次・第2次通算で引ききれない赤字を、第3次通算で退職所得から差し引くこと。退職所得が最後の受け皿となる経路を記録すること。"},d:{i_salary:180,i_biz:-320,i_retire:400,c_blue:"y"}},
"22 第3次通算で山林・退職へ届く例":{grp:"追加論点",cl:{nm:"Sさん　58歳　元会社員・不動産賃貸・林業",fm:"配偶者",st:"退職金を受け取った年に不動産所得が大幅な赤字となりました。あわせて一時所得と山林所得も生じています。赤字が山林所得・退職所得まで届く規模です。",rs:"赤字が山林所得や退職金にも及ぶのかとのご相談です。",in:"第1次・第2次・第3次の各段階を区分して処理すること。山林所得と退職所得は分離課税で総所得金額には含まれないが、第3次通算の受け皿となる点を確認すること。"},d:{i_salary:150,i_realty:-500,i_onetime:60,i_forest:40,i_retire:300,c_blue:"y"}},
"23 小規模な株式譲渡損":{grp:"追加論点",cl:{nm:"Tさん　29歳　会社員",fm:"単身",st:"はじめて特定口座を開設し少額で上場株式を売買しました。当年は売却により25万円の損失が生じ、配当を8万円受けています。",rs:"少額でも申告した方がよいのかとのご相談です。",in:"少額であっても通算・繰越の判定手順は同じであることを確認すること。申告した場合の繰越額と、申告しない場合との差を示せるよう整理すること。"},d:{i_salary:380,s_listed:-25,s_div:8,s_divmode:"separate",s_file:"y",d_ded:90}},
"24 短期・長期の譲渡赤字と充当順序":{grp:"追加論点",cl:{nm:"Uさん　52歳　会社員",fm:"配偶者",st:"所有期間3年の機械（短期）で利益、所有期間8年の資産（長期）で損失が生じました。あわせて不動産所得が赤字です。",rs:"譲渡の短期と長期、不動産の赤字をどう整理するかのご確認依頼です。",in:"総合譲渡の内部通算を行った後、経常所得グループの赤字を譲渡所得から差し引く際は短期から先に充当すること。長期譲渡の2分の1の算入は通算後に行うこと。"},d:{i_salary:300,i_realty:-200,i_cshort:100,i_clong:-40,i_onetime:40}}};
function calc(){
  const g={salary:v("i_salary"),biz:v("i_biz"),realty:v("i_realty"),landint:Math.abs(v("i_landint")),villa:Math.abs(v("i_villa")),
    misc:v("i_misc"),misca:v("i_misc_a"),miscb:v("i_misc_b"),int:v("i_int"),
    cshort:v("i_cshort"),clong:v("i_clong"),golf:Math.abs(v("i_golf")),onetime:v("i_onetime"),forest:v("i_forest"),retire:v("i_retire"),
    listed:v("s_listed"),lista:v("s_listed_a"),listb:v("s_listed_b"),div:v("s_div"),dm:sv("s_divmode"),account:sv("s_account"),file:sv("s_file")==="y",
    unlisted:v("s_unlisted"),unldiv:v("s_unldiv"),major:sv("s_major")==="y",
    rlong:v("r_long"),rshort:v("r_short"),rhome:sv("r_home")==="yes",fut:v("f_fut"),
    cstock:Math.abs(v("c_stock")),cfut:Math.abs(v("c_fut")),cpure:Math.abs(v("c_pure")),
    blue:sv("c_blue")==="y",cont:sv("c_cont")==="y",ded:Math.abs(v("d_ded"))};
  let dm=g.dm,majorFix=false;
  if(g.major&&dm==="separate"){dm="total";majorFix=true;}
  const nisa=g.account==="nisa",listed=nisa?0:g.listed,canOff=(dm==="separate"&&g.file&&!nisa);
  let realty=g.realty,rExcl=0;
  if(realty<0){const L=Math.abs(realty);rExcl=Math.min(L,g.landint+g.villa);realty=-(L-rExcl);}
  let cshort=g.cshort,clong=g.clong,cExcl=0;
  if(g.golf>0){let rem=g.golf;
    if(clong<0){const u=Math.min(Math.abs(clong),rem);clong+=u;rem-=u;cExcl+=u;}
    if(rem>0&&cshort<0){const u=Math.min(Math.abs(cshort),rem);cshort+=u;rem-=u;cExcl+=u;}}
  const misc=g.misc<0?0:g.misc,miscCut=g.misc<0?Math.abs(g.misc):0;
  const onetime=g.onetime<0?0:g.onetime,salary=g.salary<0?0:g.salary;
  let stockLoss=0,stockNet=0,divSep=canOff?Math.max(0,g.div):0,divUse=0;
  if(listed<0){stockLoss=Math.abs(listed);if(divSep>0){divUse=Math.min(stockLoss,divSep);stockLoss-=divUse;divSep-=divUse;}}
  else if(listed>0)stockNet=listed;
  const realNet=g.rlong+g.rshort,realToTotal=(realNet<0&&g.rhome)?Math.abs(realNet):0;
  const futNet=g.fut,futLoss=futNet<0?Math.abs(futNet):0;
  let cshortNet=cshort,clongNet=clong,inAb=null;
  if(cshortNet<0&&clongNet>0){const u=Math.min(Math.abs(cshortNet),clongNet);cshortNet+=u;clongNet-=u;inAb={f:"短期の赤字",t:"長期の黒字",a:u};}
  else if(clongNet<0&&cshortNet>0){const u=Math.min(Math.abs(clongNet),cshortNet);clongNet+=u;cshortNet-=u;inAb={f:"長期の赤字",t:"短期の黒字",a:u};}
  const K={int:Math.max(0,g.int),div:(dm==="total"?Math.max(0,g.div):0)+Math.max(0,g.unldiv),realty:Math.max(0,realty),biz:Math.max(0,g.biz),salary:salary,misc:Math.max(0,misc)};
  let keijou=K.int+K.div+K.realty+K.biz+K.salary+K.misc;
  let jS=Math.max(0,cshortNet),jL=Math.max(0,clongNet),ich=Math.max(0,onetime),fo=Math.max(0,g.forest),re=Math.max(0,g.retire);
  const before={keijou,jS,jL,ich,fo,re};
  let lK=(g.biz<0?Math.abs(g.biz):0)+(realty<0?Math.abs(realty):0);
  let lJ=(cshortNet<0?Math.abs(cshortNet):0)+(clongNet<0?Math.abs(clongNet):0);
  let lF=g.forest<0?Math.abs(g.forest):0;
  const trace=[];
  const t1=[];
  if(lK>0){const u=Math.min(keijou,lK);keijou-=u;lK-=u;t1.push(["不動産・事業の赤字 → 経常所得グループ内",yen(u)+" 充当／残り "+yen(-lK)]);}
  if(lJ>0){const u=Math.min(ich,lJ);ich-=u;lJ-=u;t1.push(["譲渡の赤字 → 一時所得",yen(u)+" 充当／残り "+yen(-lJ)]);}
  if(t1.length)trace.push({s:"第1次通算",o:"同じグループの中で相殺",r:t1});
  const t2=[];
  if(lK>0){
    if(jS>0){const u=Math.min(jS,lK);jS-=u;lK-=u;t2.push(["経常の赤字 → 総合譲渡（短期）",yen(u)+" 充当"]);}
    if(lK>0&&jL>0){const u=Math.min(jL,lK);jL-=u;lK-=u;t2.push(["経常の赤字 → 総合譲渡（長期）",yen(u)+" 充当"]);}
    if(lK>0&&ich>0){const u=Math.min(ich,lK);ich-=u;lK-=u;t2.push(["経常の赤字 → 一時所得",yen(u)+" 充当"]);}
    t2.push(["経常の赤字 残り",yen(-lK)]);}
  if(lJ>0){if(keijou>0){const u=Math.min(keijou,lJ);keijou-=u;lJ-=u;t2.push(["譲渡の赤字 → 経常所得グループ",yen(u)+" 充当"]);}t2.push(["譲渡の赤字 残り",yen(-lJ)]);}
  if(realToTotal>0){let rem=realToTotal;
    if(keijou>0){const u=Math.min(keijou,rem);keijou-=u;rem-=u;t2.push(["居住用財産の譲渡損失 → 経常所得グループ",yen(u)+" 充当"]);}
    if(rem>0&&jS>0){const u=Math.min(jS,rem);jS-=u;rem-=u;t2.push(["居住用財産の譲渡損失 → 短期譲渡",yen(u)+" 充当"]);}
    if(rem>0&&jL>0){const u=Math.min(jL,rem);jL-=u;rem-=u;t2.push(["居住用財産の譲渡損失 → 長期譲渡",yen(u)+" 充当"]);}
    if(rem>0&&ich>0){const u=Math.min(ich,rem);ich-=u;rem-=u;t2.push(["居住用財産の譲渡損失 → 一時所得",yen(u)+" 充当"]);}
    lK+=rem;if(rem>0)t2.push(["居住用財産の譲渡損失 残り",yen(-rem)]);}
  if(t2.length)trace.push({s:"第2次通算",o:"別のグループの黒字へ（経常の赤字は短期譲渡から先に）",r:t2});
  const t3=[];
  if(lK>0&&fo>0){const u=Math.min(fo,lK);fo-=u;lK-=u;t3.push(["不動産・事業の赤字 → 山林所得",yen(u)+" 充当"]);}
  if(lJ>0&&fo>0){const u=Math.min(fo,lJ);fo-=u;lJ-=u;t3.push(["譲渡の赤字 → 山林所得",yen(u)+" 充当"]);}
  if(lF>0){
    if(keijou>0){const u=Math.min(keijou,lF);keijou-=u;lF-=u;t3.push(["山林の赤字 → 経常所得グループ",yen(u)+" 充当"]);}
    if(lF>0&&jS>0){const u=Math.min(jS,lF);jS-=u;lF-=u;t3.push(["山林の赤字 → 短期譲渡",yen(u)+" 充当"]);}
    if(lF>0&&jL>0){const u=Math.min(jL,lF);jL-=u;lF-=u;t3.push(["山林の赤字 → 長期譲渡",yen(u)+" 充当"]);}
    if(lF>0&&ich>0){const u=Math.min(ich,lF);ich-=u;lF-=u;t3.push(["山林の赤字 → 一時所得",yen(u)+" 充当"]);}}
  if(lK>0&&re>0){const u=Math.min(re,lK);re-=u;lK-=u;t3.push(["不動産・事業の赤字 → 退職所得",yen(u)+" 充当"]);}
  if(lJ>0&&re>0){const u=Math.min(re,lJ);re-=u;lJ-=u;t3.push(["譲渡の赤字 → 退職所得",yen(u)+" 充当"]);}
  if(lF>0&&re>0){const u=Math.min(re,lF);re-=u;lF-=u;t3.push(["山林の赤字 → 退職所得",yen(u)+" 充当"]);}
  if(t3.length)trace.push({s:"第3次通算",o:"山林所得 → 退職所得（不動産・事業の損失を先に）",r:t3});
  const residual=lK+lJ+lF;
  const jLh=jL/2,ichh=ich/2,totalIncome=keijou+jS+jLh+ichh;
  let afterTotal=totalIncome,afterStock=(stockLoss>0?0:stockNet+divSep),afterFut=Math.max(0,futNet);
  let nextStock=stockLoss,nextFut=futLoss,nextPure=residual,csUse=0,csR="",cfUse=0,cpUse=0;
  if(g.cstock>0){
    if(!g.file||!g.cont)csR="要件不充足";
    else if(afterStock>0){csUse=Math.min(g.cstock,afterStock);afterStock-=csUse;nextStock+=g.cstock-csUse;}
    else{nextStock+=g.cstock;csR="控除先なし";}}
  if(g.cfut>0&&g.file&&g.cont){if(afterFut>0){cfUse=Math.min(g.cfut,afterFut);afterFut-=cfUse;nextFut+=g.cfut-cfUse;}else nextFut+=g.cfut;}
  if(g.cpure>0&&g.blue){cpUse=Math.min(g.cpure,afterTotal);afterTotal-=cpUse;nextPure+=g.cpure-cpUse;}
  if(residual>0&&!g.blue)nextPure=0;
  if(stockLoss>0&&(!g.file||nisa))nextStock=0;
  if(futLoss>0&&!g.file)nextFut=0;
  const taxTotal=Math.max(0,afterTotal-g.ded);
  let dedRest=Math.max(0,g.ded-afterTotal),dedSep=0,dedPath=[];
  let sRS=(realNet>0)?Math.max(0,g.rshort):0,sRL=(realNet>0)?Math.max(0,g.rlong):0;
  let sStock=Math.max(0,afterStock),sUnl=Math.max(0,g.unlisted),sFut=afterFut,sFo=fo,sRe=re;
  if(dedRest>0){let r=dedRest;
    const st=[["土地建物（短期）",()=>sRS,x=>sRS=x],["土地建物（長期）",()=>sRL,x=>sRL=x],["上場株式等",()=>sStock,x=>sStock=x],["一般株式等",()=>sUnl,x=>sUnl=x],["先物取引",()=>sFut,x=>sFut=x],["山林所得",()=>sFo,x=>sFo=x],["退職所得",()=>sRe,x=>sRe=x]];
    st.forEach(([nm,get,set])=>{const c=get();if(r>0&&c>0){const u=Math.min(c,r);set(c-u);r-=u;dedSep+=u;dedPath.push([nm,yen(u)]);}});}
  return {g,dm,majorFix,nisa,listed,canOff,realty,rExcl,cshort,clong,cExcl,cshortNet,clongNet,inAb,misc,miscCut,onetime,salary,
    stockLoss,stockNet,divSep,divUse,realNet,realToTotal,futNet,futLoss,K,before,keijou,jS,jL,jLh,ich,ichh,fo,re,
    trace,residual,totalIncome,afterTotal,afterStock,afterFut,nextStock,nextFut,nextPure,csUse,csR,cfUse,cpUse,
    taxTotal,dedRest,dedSep,dedPath,sStock,sUnl,sRS,sRL,sFut,sFo,sRe};
}
