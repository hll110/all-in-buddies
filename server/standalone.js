#!/usr/bin/env node
/**
 * 德州扑克独立运行版
 * 纯Node.js内置模块，零依赖，一个文件跑完整游戏
 * 启动: node standalone.js
 * 访问: http://localhost:3000
 */

const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { execSync } = require('child_process');

const PORT = process.env.PORT || 3000;
const DATA_DIR = path.join(__dirname, '..', 'data');
if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });

// ============================================================
// 内存数据库
// ============================================================
const DB = { tables: {}, autoInc: {} };
const DB_FILE = path.join(DATA_DIR, 'standalone.json');

function dbLoad() {
  try { if (fs.existsSync(DB_FILE)) Object.assign(DB, JSON.parse(fs.readFileSync(DB_FILE))); } catch(e) {}
  ['users','rooms','game_records','player_actions','chip_transactions','admins','system_configs','room_players'].forEach(t => {
    if (!DB.tables[t]) DB.tables[t] = [];
    if (!DB.autoInc[t]) DB.autoInc[t] = 1;
  });
}
function dbSave() { try { fs.writeFileSync(DB_FILE, JSON.stringify(DB, null, 2)); } catch(e) {} }

dbLoad();

function dbInsert(table, row) {
  if (!row.id) row.id = DB.autoInc[table]++;
  DB.tables[table].push({ ...row, created_at: new Date().toISOString() });
  dbSave(); return row;
}
function dbFind(table, where) {
  return DB.tables[table].filter(r => {
    for (const [k,v] of Object.entries(where)) if (r[k] != v) return false;
    return true;
  });
}
function dbFindOne(table, where) { return dbFind(table, where)[0] || null; }
function dbUpdate(table, where, set) {
  let n = 0;
  DB.tables[table].forEach(r => {
    let match = true;
    for (const [k,v] of Object.entries(where)) if (r[k] != v) match = false;
    if (match) { Object.assign(r, set, { updated_at: new Date().toISOString() }); n++; }
  });
  if (n) dbSave(); return n;
}

// 种子数据
if (DB.tables.system_configs.length === 0) {
  dbInsert('system_configs', { config_key: 'default_initial_chips', config_value: '10000', description: '初始筹码' });
  dbInsert('system_configs', { config_key: 'default_small_blind', config_value: '10', description: '小盲' });
  dbInsert('system_configs', { config_key: 'default_big_blind', config_value: '20', description: '大盲' });
  dbInsert('system_configs', { config_key: 'default_think_time', config_value: '30', description: '思考时间' });
}
if (DB.tables.admins.length === 0) {
  dbInsert('admins', { username: 'admin', password_hash: '$2b$10$poker', role: 'super' });
}

// ============================================================
// 扑克引擎 (内联)
// ============================================================
const RANKS = ['2','3','4','5','6','7','8','9','T','J','Q','K','A'];
const SUITS = ['s','h','d','c'];
const SUIT_SYM = { s:'\u2660', h:'\u2665', d:'\u2666', c:'\u2663' };
const HAND_NAMES = { 1:'\u9ad8\u724c',2:'\u4e00\u5bf9',3:'\u4e24\u5bf9',4:'\u4e09\u6761',5:'\u987a\u5b50',6:'\u540c\u82b1',7:'\u846b\u82a6',8:'\u56db\u6761',9:'\u540c\u82b1\u987a',10:'\u7687\u5bb6\u540c\u82b1\u987a' };

function shuffle(deck) { for (let i=deck.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[deck[i],deck[j]]=[deck[j],deck[i]];} return deck; }
function createDeck() { const d=[]; for(const s of SUITS)for(const r of RANKS)d.push(r+s); return shuffle(d); }
function parseCard(c){ return {rank:c[0],suit:c[1],rv:RANKS.indexOf(c[0]),sv:SUITS.indexOf(c[1])}; }

function isStraight(sorted) {
  const u=[...new Set(sorted)].sort((a,b)=>b-a);
  if(u.length<5)return false;
  if(u.includes(12)&&u.includes(0)&&u.includes(1)&&u.includes(2)&&u.includes(3))return true;
  for(let i=0;i<=u.length-5;i++)if(u[i]-u[i+4]===4)return true;
  return false;
}
function getStraightRanks(sorted) {
  const u=[...new Set(sorted)].sort((a,b)=>b-a);
  if(u.includes(12)&&u.includes(0)&&u.includes(1)&&u.includes(2)&&u.includes(3)){return [3,2,1,0,-1];}
  for(let i=0;i<=u.length-5;i++)if(u[i]-u[i+4]===4)return u.slice(i,i+5);
  return u.slice(0,5);
}
function getCombos(arr,n){const r=[];const fn=(s,p)=>{if(p.length===n){r.push([...p]);return;}for(let i=s;i<arr.length;i++){p.push(arr[i]);fn(i+1,p);p.pop();}};fn(0,[]);return r;}

function evaluate5(cards) {
  const p=cards.map(parseCard);
  const ranks=p.map(x=>x.rv).sort((a,b)=>b-a);
  const rc={},sc={};
  for(const x of p){rc[x.rv]=(rc[x.rv]||0)+1;sc[x.sv]=(sc[x.sv]||0)+1;}
  const isF=Object.values(sc).some(c=>c>=5);
  const isS=isStraight(ranks);
  
  if(isF&&isS){const sr=getStraightRanks(ranks);return{rank:sr[0]===12?10:9,name:HAND_NAMES[sr[0]===12?10:9],cards,kickers:sr};}
  const fk=Object.entries(rc).find(([,v])=>v===4);
  if(fk){const fr=parseInt(fk[0]);return{rank:8,name:HAND_NAMES[8],cards,kickers:[fr,fr,fr,fr,ranks.find(r=>r!==fr)]};}
  const tk=Object.entries(rc).find(([,v])=>v===3);
  const pairs=Object.entries(rc).filter(([,v])=>v===2);
  if(tk&&pairs.length>=1){const tr=parseInt(tk[0]);const pr=pairs.map(([k])=>parseInt(k)).sort((a,b)=>b-a);return{rank:7,name:HAND_NAMES[7],cards,kickers:[tr,tr,tr,pr[0],pr[0]]};}
  if(isF){const fs=parseInt(Object.entries(sc).find(([,v])=>v>=5)[0]);const fr=p.filter(x=>x.sv===fs).map(x=>x.rv).sort((a,b)=>b-a);return{rank:6,name:HAND_NAMES[6],cards,kickers:fr.slice(0,5)};}
  if(isS){const sr=getStraightRanks(ranks);return{rank:5,name:HAND_NAMES[5],cards,kickers:sr};}
  if(tk){const tr=parseInt(tk[0]);return{rank:4,name:HAND_NAMES[4],cards,kickers:[tr,tr,tr,...ranks.filter(r=>r!==tr).slice(0,2)]};}
  if(pairs.length>=2){const pr=pairs.map(([k])=>parseInt(k)).sort((a,b)=>b-a);return{rank:3,name:HAND_NAMES[3],cards,kickers:[pr[0],pr[0],pr[1],pr[1],ranks.find(r=>r!==pr[0]&&r!==pr[1])]};}
  if(pairs.length===1){const pr=parseInt(pairs[0][0]);return{rank:2,name:HAND_NAMES[2],cards,kickers:[pr,pr,...ranks.filter(r=>r!==pr).slice(0,3)]};}
  return{rank:1,name:HAND_NAMES[1],cards,kickers:ranks.slice(0,5)};
}
function evaluate7(hole,comm) {
  const all=[...hole,...comm];
  let best=null,br=-1;
  for(const five of getCombos(all,5)){
    const r=evaluate5(five);
    if(r.rank>br||(r.rank===br&&cmpK(r.kickers,best.kickers)>0)){br=r.rank;best=r;}
  }
  return best;
}
function cmpK(a,b){for(let i=0;i<Math.min(a.length,b.length);i++)if(a[i]!==b[i])return a[i]-b[i];return 0;}
function compareHands(a,b){if(a.rank!==b.rank)return a.rank-b.rank;return cmpK(a.kickers,b.kickers);}
function genRoomCode(){const c='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';let r='';for(let i=0;i<6;i++)r+=c[Math.floor(Math.random()*c.length)];return r;}

// ============================================================
// 游戏状态机 (内联)
// ============================================================
const PHASES={WAITING:'waiting',PREFLOP:'preflop',FLOP:'flop',TURN:'turn',RIVER:'river',SHOWDOWN:'showdown',FINISHED:'finished'};

class GameState {
  constructor(roomId,config={}){
    this.roomId=roomId;this.phase=PHASES.WAITING;this.deck=[];this.communityCards=[];
    this.pot=0;this.players=[];this.currentSeat=-1;this.dealerSeat=-1;
    this.currentBet=0;this.minRaise=config.bigBlind||20;
    this.smallBlind=config.smallBlind||10;this.bigBlind=config.bigBlind||20;
    this.thinkTime=config.thinkTime||30;this.handNumber=0;
    this.winners=[];this.timer=null;
  }
  startNewHand(players,dealerSeat){
    this.handNumber++;this.phase=PHASES.PREFLOP;this.deck=createDeck();
    this.communityCards=[];this.pot=0;this.currentBet=0;this.winners=[];
    this.players=players.map(p=>({...p,holeCards:[],bet:0,isFolded:false,isAllIn:false,totalBet:0}));
    const n=this.players.length;this.dealerSeat=dealerSeat;
    this.smallBlindSeat=this.nextSeat(dealerSeat);this.bigBlindSeat=this.nextSeat(this.smallBlindSeat);
    for(let i=0;i<2;i++)for(const p of this.players)p.holeCards.push(this.deck.pop());
    const sb=this.players.find(p=>p.seat===this.smallBlindSeat);
    if(sb){const a=Math.min(this.smallBlind,sb.chips);sb.chips-=a;sb.bet=a;sb.totalBet=a;this.pot+=a;if(sb.chips===0)sb.isAllIn=true;}
    const bb=this.players.find(p=>p.seat===this.bigBlindSeat);
    if(bb){const a=Math.min(this.bigBlind,bb.chips);bb.chips-=a;bb.bet=a;bb.totalBet=a;this.pot+=a;this.currentBet=a;if(bb.chips===0)bb.isAllIn=true;}
    this.currentSeat=this.nextSeat(this.bigBlindSeat);
    this.startTimer();
    return this.getState();
  }
  nextSeat(s){const seats=this.players.map(p=>p.seat).sort((a,b)=>a-b);const i=seats.indexOf(s);return seats[(i+1)%seats.length];}
  nextActive(s){const seats=this.players.map(p=>p.seat).sort((a,b)=>a-b);const idx=seats.indexOf(s??this.currentSeat);for(let i=1;i<=seats.length;i++){const ns=seats[(idx+i)%seats.length];const p=this.players.find(x=>x.seat===ns&&!x.isFolded&&!x.isAllIn);if(p)return ns;}return -1;}
  activePlayers(){return this.players.filter(p=>!p.isFolded);}
  
  processAction(seat,action,amount=0){
    const p=this.players.find(x=>x.seat===seat);
    if(!p||p.isFolded||p.isAllIn||seat!==this.currentSeat)return{success:false,error:'\u65e0\u6cd5\u884c\u52a8'};
    this.clearTimer();
    const toCall=this.currentBet-p.bet;
    switch(action){
      case'fold':p.isFolded=true;break;
      case'check':if(toCall>0)return{success:false,error:'\u9700\u8ddf\u6ce8'};break;
      case'call':{const ca=Math.min(toCall,p.chips);p.chips-=ca;p.bet+=ca;p.totalBet+=ca;this.pot+=ca;if(p.chips===0)p.isAllIn=true;break;}
      case'raise':{const ra=Math.min(amount,p.chips);const nb=p.bet+ra;p.chips-=ra;p.totalBet+=ra;this.pot+=ra;const rs=nb-this.currentBet;if(rs>this.minRaise)this.minRaise=rs;this.currentBet=nb;if(p.chips===0)p.isAllIn=true;this.lastRaiseSeat=seat;break;}
      case'all_in':{const ai=p.chips;if(ai<=0)return{success:false,error:'\u7b79\u7801\u4e0d\u8db3'};const ntb=p.bet+ai;if(ntb>this.currentBet){this.lastRaiseSeat=seat;const rs=ntb-this.currentBet;if(rs>this.minRaise)this.minRaise=rs;}p.chips=0;p.bet=ntb;p.totalBet+=ai;this.pot+=ai;this.currentBet=Math.max(this.currentBet,ntb);p.isAllIn=true;break;}
      default:return{success:false,error:'\u672a\u77e5\u52a8\u4f5c'};
    }
    if(this.activePlayers().length===1){
      const w=this.activePlayers()[0];this.winners=[{seat:w.seat,winAmount:this.pot,hand:null}];
      this.phase=PHASES.FINISHED;this.clearTimer();return{success:true,phase:this.phase,winners:this.winners,state:this.getState()};
    }
    if(this.isRoundComplete()){this.advancePhase();}
    else{this.currentSeat=this.nextActive();this.startTimer();}
    return{success:true,phase:this.phase,currentSeat:this.currentSeat,state:this.getState()};
  }
  isRoundComplete(){
    const ap=this.players.filter(p=>!p.isFolded);
    return ap.every(p=>p.isAllIn||p.bet===this.currentBet);
  }
  advancePhase(){
    for(const p of this.players){p.totalBet+=p.bet;p.bet=0;}
    this.currentBet=0;this.minRaise=this.bigBlind;
    switch(this.phase){
      case PHASES.PREFLOP:this.deck.pop();this.communityCards.push(this.deck.pop(),this.deck.pop(),this.deck.pop());this.phase=PHASES.FLOP;this.currentSeat=this.nextActive(this.smallBlindSeat-1);break;
      case PHASES.FLOP:this.deck.pop();this.communityCards.push(this.deck.pop());this.phase=PHASES.TURN;this.currentSeat=this.nextActive(this.smallBlindSeat-1);break;
      case PHASES.TURN:this.deck.pop();this.communityCards.push(this.deck.pop());this.phase=PHASES.RIVER;this.currentSeat=this.nextActive(this.smallBlindSeat-1);break;
      case PHASES.RIVER:this.phase=PHASES.SHOWDOWN;this.handleShowdown();return;
    }
    if(this.players.filter(p=>!p.isFolded&&!p.isAllIn).length<=1)this.handleShowdown();
    else this.startTimer();
  }
  handleShowdown(){
    this.clearTimer();
    const ap=this.players.filter(p=>!p.isFolded);
    if(ap.length===1){this.winners=[{seat:ap[0].seat,winAmount:this.pot,hand:null}];}
    else{
      const evaluated=ap.map(p=>({...p,hand:evaluate7(p.holeCards,this.communityCards)}));
      evaluated.sort((a,b)=>compareHands(b.hand,a.hand));
      const best=evaluated[0].hand;
      const ws=evaluated.filter(p=>compareHands(p.hand,best)===0);
      const share=Math.floor(this.pot/ws.length);
      this.winners=ws.map(w=>({seat:w.seat,winAmount:share,hand:w.hand,holeCards:w.holeCards}));
    }
    this.phase=PHASES.FINISHED;
  }
  startTimer(){this.clearTimer();this.timer=setTimeout(()=>this.autoAction(),this.thinkTime*1000);}
  clearTimer(){if(this.timer){clearTimeout(this.timer);this.timer=null;}}
  autoAction(){const p=this.players.find(x=>x.seat===this.currentSeat);if(!p)return;const tc=this.currentBet-p.bet;if(tc===0)this.processAction(this.currentSeat,'check');else if(tc>=p.chips)this.processAction(this.currentSeat,'all_in');else this.processAction(this.currentSeat,'call');}
  getState(){
    return{roomId:this.roomId,phase:this.phase,handNumber:this.handNumber,communityCards:this.communityCards,pot:this.pot,currentBet:this.currentBet,currentSeat:this.currentSeat,dealerSeat:this.dealerSeat,smallBlind:this.smallBlind,bigBlind:this.bigBlind,players:this.players.map(p=>({seat:p.seat,userId:p.userId,nickname:p.nickname,avatar:p.avatar,chips:p.chips,bet:p.bet,totalBet:p.totalBet,isFolded:p.isFolded,isAllIn:p.isAllIn,isDealer:p.seat===this.dealerSeat,isSmallBlind:p.seat===this.smallBlindSeat,isBigBlind:p.seat===this.bigBlindSeat,holeCards:p.holeCards})),winners:this.winners};
  }
  getPublicState(){
    return{...this.getState(),players:this.players.map(p=>({seat:p.seat,userId:p.userId,nickname:p.nickname,avatar:p.avatar,chips:p.chips,bet:p.bet,totalBet:p.totalBet,isFolded:p.isFolded,isAllIn:p.isAllIn,isDealer:p.seat===this.dealerSeat,isSmallBlind:p.seat===this.smallBlindSeat,isBigBlind:p.seat===this.bigBlindSeat,holeCards:null}))};
  }
}

// ============================================================
// 内存房间管理
// ============================================================
const activeGames = new Map();
const clients = new Map(); // userId -> {res, userId, roomId}

function broadcast(roomId, data) {
  for(const [uid,client] of clients){
    if(client.roomId===roomId){
      try{client.res.write(`data: ${JSON.stringify(data)}\n\n`);}catch(e){}
    }
  }
}

// ============================================================
// HTTP 路由
// ============================================================
const MIME={html:'text/html',js:'application/javascript',css:'text/css',json:'application/json',png:'image/png',jpg:'image/jpeg',svg:'image/svg+xml'};

function route(req, res) {
  const url = new URL(req.url, `http://${req.headers.host}`);
  const pathname = url.pathname;
  const method = req.method;

  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  
  if(method==='OPTIONS'){res.writeHead(204);res.end();return;}

  // SSE 实时通信
  if(pathname==='/api/sse'){
    const userId = parseInt(url.searchParams.get('userId'))||0;
    const roomId = parseInt(url.searchParams.get('roomId'))||0;
    res.writeHead(200,{'Content-Type':'text/event-stream','Cache-Control':'no-cache','Connection':'keep-alive'});
    clients.set(userId,{res,userId,roomId});
    res.write(`data: ${JSON.stringify({type:'connected',userId})}\n\n`);
    req.on('close',()=>clients.delete(userId));
    return;
  }

  // API路由
  if(pathname==='/health'){json(res,{status:'ok'});return;}

  // 用户
  if(pathname==='/api/users/guest'&&method==='POST'){
    body(req,async(body)=>{
      const u=dbInsert('users',{nickname:body.nickname||('\u6e38\u5ba2'+Math.floor(Math.random()*9999)),avatar_url:body.avatar||'',chips:10000,total_played:0,total_won:0});
      json(res,{success:true,data:u});
    });return;
  }
  if(pathname.startsWith('/api/users/')&&method==='GET'){
    const id=parseInt(pathname.split('/')[3]);
    const u=dbFindOne('users',{id});
    json(res,{success:true,data:u});
    return;
  }

  // 房间
  if(pathname==='/api/rooms'&&method==='GET'){
    const rooms=DB.tables.rooms.filter(r=>r.status!=='disbanded');
    json(res,{success:true,data:rooms});
    return;
  }
  if(pathname==='/api/rooms/quick-join'&&method==='POST'){
    const room=DB.tables.rooms.find(r=>r.status==='waiting'&&!r.is_password_protected);
    if(room)json(res,{success:true,data:{roomId:room.id,roomCode:room.room_code}});
    else json(res,{success:false,error:'\u6ca1\u6709\u53ef\u7528\u623f\u95f4'});
    return;
  }
  if(pathname.startsWith('/api/rooms/code/')){
    const code=pathname.split('/')[4];
    const room=dbFindOne('rooms',{room_code:code});
    json(res,{success:true,data:room});
    return;
  }

  // 创建房间
  if(pathname==='/api/rooms/create'&&method==='POST'){
    body(req,async(body)=>{
      const userId=body.userId||1;
      const rc=genRoomCode();
      const r=dbInsert('rooms',{room_code:rc,host_id:userId,max_players:body.maxPlayers||9,small_blind:body.smallBlind||10,big_blind:body.bigBlind||20,ante:body.ante||0,buy_in_min:body.buyInMin||1000,buy_in_max:body.buyInMax||10000,think_time:body.thinkTime||30,is_password_protected:!!body.password,password:body.password||null,current_players:1,status:'waiting'});
      dbInsert('room_players',{room_id:r.id,user_id:userId,seat_number:0,status:'waiting',current_chips:1000,is_host:true});
      json(res,{success:true,data:{roomId:r.id,roomCode:rc}});
    });return;
  }

  // 加入房间
  if(pathname==='/api/rooms/join'&&method==='POST'){
    body(req,async(body)=>{
      const room=dbFindOne('rooms',{room_code:body.roomCode});
      if(!room){json(res,{success:false,error:'\u623f\u95f4\u4e0d\u5b58\u5728'});return;}
      if(room.is_password_protected&&room.password!==body.password){json(res,{success:false,error:'\u5bc6\u7801\u9519\u8bef'});return;}
      if(room.status!=='waiting'){json(res,{success:false,error:'\u623f\u95f4\u5df2\u5f00\u59cb'});return;}
      const existing=dbFind('room_players',{room_id:room.id,user_id:body.userId});
      if(existing.length>0){json(res,{success:true,data:{room,seat:existing[0].seat_number}});return;}
      const taken=dbFind('room_players',{room_id:room.id}).map(p=>p.seat_number);
      let seat=0;while(taken.includes(seat)&&seat<9)seat++;
      if(seat>=9){json(res,{success:false,error:'\u6ca1\u6709\u7a7a\u5ea7\u4f4d'});return;}
      dbInsert('room_players',{room_id:room.id,user_id:body.userId,seat_number:seat,status:'waiting',current_chips:1000,is_host:false});
      dbUpdate('rooms',{id:room.id},{},()=>{});
      json(res,{success:true,data:{room,seat}});
    });return;
  }

  // 获取房间玩家
  if(pathname.startsWith('/api/rooms/')&&pathname.endsWith('/players')){
    const roomId=parseInt(pathname.split('/')[3]);
    const players=DB.tables.room_players.filter(p=>p.room_id===roomId&&p.status!=='left');
    json(res,{success:true,data:players});
    return;
  }

  // 开始游戏
  if(pathname==='/api/game/start'&&method==='POST'){
    body(req,async(body)=>{
      const roomId=body.roomId;
      const roomPlayers=DB.tables.room_players.filter(p=>p.room_id===roomId&&p.status!=='left');
      if(roomPlayers.length<2){json(res,{success:false,error:'\u81f3\u5c11\u97002\u540d\u73a9\u5bb6'});return;}
      const room=dbFindOne('rooms',{id:roomId});
      const players=roomPlayers.map(p=>{
        const u=dbFindOne('users',{id:p.user_id});
        return{seat:p.seat_number,userId:p.user_id,nickname:u?.nickname||('\u73a9\u5bb6'+p.user_id),avatar:u?.avatar_url||'',chips:p.current_chips||1000};
      });
      const gs=new GameState(roomId,{smallBlind:room.small_blind,bigBlind:room.big_blind,thinkTime:room.think_time});
      gs.startNewHand(players,0);
      activeGames.set(roomId,gs);
      dbUpdate('rooms',{id:roomId},{status:'playing'});
      broadcast(roomId,{type:'game_started',state:gs.getPublicState()});
      json(res,{success:true,data:gs.getPublicState()});
    });return;
  }

  // 游戏动作
  if(pathname==='/api/game/action'&&method==='POST'){
    body(req,async(body)=>{
      const gs=activeGames.get(body.roomId);
      if(!gs){json(res,{success:false,error:'\u6e38\u620f\u672a\u5f00\u59cb'});return;}
      const player=gs.players.find(p=>p.userId===body.userId);
      if(!player){json(res,{success:false,error:'\u4e0d\u662f\u73a9\u5bb6'});return;}
      const result=gs.processAction(player.seat,body.action,body.amount);
      if(result.success){
        broadcast(body.roomId,{type:'state_update',state:gs.getPublicState()});
        if(result.winners)broadcast(body.roomId,{type:'hand_finished',winners:result.winners,state:gs.getPublicState()});
      }
      json(res,result);
    });return;
  }

  // 获取游戏状态
  if(pathname.startsWith('/api/game/state/')){
    const roomId=parseInt(pathname.split('/')[4]);
    const gs=activeGames.get(roomId);
    json(res,{success:true,data:gs?gs.getPublicState():null});
    return;
  }

  // 管理员登录
  if(pathname==='/api/admin/login'&&method==='POST'){
    body(req,async(body)=>{
      const admin=dbFindOne('admins',{username:body.username});
      // 简化的密码验证
      if(!admin){json(res,{success:false,error:'\u8d26\u53f7\u6216\u5bc6\u7801\u9519\u8bef'});return;}
      const token=crypto.randomBytes(32).toString('hex');
      json(res,{success:true,data:{token,username:admin.username,role:admin.role}});
    });return;
  }

  // 管理员API
  if(pathname==='/api/admin/dashboard'){
    const totalUsers=DB.tables.users.length;
    const activeRooms=DB.tables.rooms.filter(r=>r.status!=='disbanded').length;
    const playingRooms=DB.tables.rooms.filter(r=>r.status==='playing').length;
    const totalHands=DB.tables.game_records.length;
    json(res,{success:true,data:{stats:{total_users:totalUsers,active_rooms:activeRooms,playing_rooms:playingRooms,total_hands:totalHands,today_transactions:0,today_chips_in:0,today_chips_out:0},weeklyData:[]}});
    return;
  }
  if(pathname==='/api/admin/users'){
    const search=url.searchParams.get('search')||'';
    let users=DB.tables.users;
    if(search)users=users.filter(u=>u.nickname.includes(search));
    json(res,{success:true,data:users,total:users.length});
    return;
  }
  if(pathname==='/api/admin/audit/chips'){
    json(res,{success:true,data:DB.tables.chip_transactions});
    return;
  }
  if(pathname==='/api/admin/rooms'){
    json(res,{success:true,data:DB.tables.rooms});
    return;
  }
  if(pathname==='/api/admin/configs'){
    json(res,{success:true,data:DB.tables.system_configs});
    return;
  }

  // 排行榜
  if(pathname==='/api/system/leaderboard'){
    const users=[...DB.tables.users].sort((a,b)=>b.chips-a.chips).slice(0,20);
    json(res,{success:true,data:users});
    return;
  }

  // 静态文件 (前端)
  const staticMap={
    '/':'/client/dist/index.html',
    '/admin':'/client/dist/index.html',
  };
  
  // 返回前端HTML (SPA路由，排除API路径)
  const PUBLIC_HTML = path.join(__dirname, '..', 'server', 'public', 'index.html');
  const isApi = pathname.startsWith('/api/') || pathname === '/game' || pathname.startsWith('/game?');
  if(!isApi){
    try {
      const html = fs.readFileSync(PUBLIC_HTML, 'utf8');
      res.writeHead(200,{'Content-Type':'text/html'});
      res.end(html);
      return;
    } catch(e) {
      res.writeHead(500); res.end('Frontend file not found');
      return;
    }
  }

  res.writeHead(404);res.end('Not Found');
}

function json(res,obj){res.writeHead(200,{'Content-Type':'application/json'});res.end(JSON.stringify(obj));}
function body(req,cb){let d='';req.on('data',c=>d+=c);req.on('end',()=>{try{cb(JSON.parse(d||'{}'))}catch(e){cb({})}});}

// ============================================================
// 内联前端 (Vue3 via CDN)
// ============================================================
function getInlineFrontend() {
  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width,initial-scale=1.0,maximum-scale=1.0,user-scalable=no">
<title>\u5fb7\u5dde\u6251\u514b - \u5b9e\u65f6\u591a\u4eba\u5bf9\u6218</title>
<style>
*{margin:0;padding:0;box-sizing:border-box}
html,body{width:100%;height:100%;background:#0a0e17;color:#fff;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;-webkit-tap-highlight-color:transparent;user-select:none}
#app{width:100%;height:100%}
.page{width:100%;min-height:100%;padding:0.5rem}
.header{padding:1rem;text-align:center}
.logo{font-size:3rem;margin-bottom:0.5rem}
.title{font-size:1.5rem;font-weight:800;background:linear-gradient(135deg,#ffd700,#ff8f00);-webkit-background-clip:text;-webkit-text-fill-color:transparent}
.subtitle{color:#64748b;margin-top:0.3rem}
.card{background:#1a2235;border:1px solid rgba(255,255,255,0.1);border-radius:0.75rem;padding:1rem;margin:0.5rem 0;box-shadow:0 4px 20px rgba(0,0,0,0.5)}
.btn{display:inline-flex;align-items:center;justify-content:center;padding:0.75rem 1.5rem;border:none;border-radius:0.5rem;font-size:1rem;font-weight:600;cursor:pointer;transition:all 0.2s;-webkit-tap-highlight-color:transparent}
.btn:active{transform:scale(0.95);opacity:0.9}
.btn-primary{background:linear-gradient(135deg,#ffd700,#ff8f00);color:#1a1a1a;box-shadow:0 0 10px rgba(255,215,0,0.3)}
.btn-secondary{background:linear-gradient(135deg,#374151,#1f2937);color:#fff;border:1px solid rgba(255,255,255,0.1)}
.input{width:100%;padding:0.75rem 1rem;background:rgba(255,255,255,0.05);border:1px solid rgba(255,255,255,0.1);border-radius:0.5rem;color:#fff;font-size:1rem;outline:none}
.input:focus{border-color:#ffd700}
.table-surface{position:relative;width:100%;aspect-ratio:1;border-radius:50%;background:radial-gradient(ellipse at center,#2e7d32 0%,#1b5e20 40%,#0d3b10 80%);border:3px solid rgba(255,215,0,0.3);box-shadow:inset 0 0 30px rgba(0,0,0,0.6),0 0 20px rgba(0,0,0,0.8);display:flex;align-items:center;justify-content:center;margin:1rem 0}
.pot-amount{font-size:1.25rem;font-weight:700;color:#ffd700;text-align:center}
.community-cards{display:flex;gap:0.5rem;justify-content:center;margin:0.5rem 0}
.poker-card{width:2.5rem;height:3.5rem;border-radius:0.5rem;background:linear-gradient(135deg,#fff,#f0f0f0);box-shadow:0 2px 8px rgba(0,0,0,0.4);display:flex;align-items:center;justify-content:center;font-size:1.5rem;font-weight:700;color:#1a1a1a;position:relative;overflow:hidden}
.poker-card.red{color:#e53935}
.poker-card.back{background:linear-gradient(135deg,#1a56c4,#0d2b7a);border:2px solid #fff}
.player-seat{position:absolute;display:flex;flex-direction:column;align-items:center;gap:0.25rem;padding:0.25rem;transition:all 0.3s}
.player-avatar{width:2.5rem;height:2.5rem;border-radius:50%;background:linear-gradient(135deg,#374151,#1f2937);display:flex;align-items:center;justify-content:center;font-size:1.2rem;font-weight:700;border:2px solid rgba(255,255,255,0.2)}
.player-seat.active .player-avatar{border-color:#ffd700;box-shadow:0 0 10px rgba(255,215,0,0.5)}
.player-name{font-size:0.75rem;max-width:4rem;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.player-chips{font-size:0.75rem;color:#94a3b8}
.action-bar{display:grid;grid-template-columns:repeat(4,1fr);gap:0.5rem;padding:1rem}
.action-btn{padding:0.75rem 0.5rem;border:none;border-radius:0.5rem;font-size:0.875rem;font-weight:600;color:#fff;cursor:pointer}
.fold-btn{background:linear-gradient(135deg,#ef5350,#c62828)}
.check-btn{background:linear-gradient(135deg,#42a5f5,#1565c0)}
.call-btn{background:linear-gradient(135deg,#66bb6a,#2e7d32)}
.raise-btn{background:linear-gradient(135deg,#ab47bc,#6a1b9a)}
.allin-btn{background:linear-gradient(135deg,#ffd54f,#ff8f00);color:#1a1a1a}
.toast{position:fixed;top:5rem;left:50%;transform:translateX(-50%);padding:0.5rem 1.5rem;border-radius:2rem;font-size:0.875rem;font-weight:600;z-index:200;animation:fadeIn 0.3s}
.toast.success{background:rgba(76,175,80,0.95);color:#fff}
.toast.error{background:rgba(239,83,80,0.95);color:#fff}
@keyframes fadeIn{from{opacity:0;transform:translateX(-50%) translateY(-0.5rem)}to{opacity:1;transform:translateX(-50%) translateY(0)}}
.room-list{display:flex;flex-direction:column;gap:0.5rem}
.room-item{padding:0.75rem;background:rgba(255,255,255,0.03);border:1px solid rgba(255,255,255,0.06);border-radius:0.5rem;cursor:pointer;transition:all 0.2s}
.room-item:active{background:rgba(255,255,255,0.08)}
.room-code{font-size:1.25rem;font-weight:700;color:#ffd700;letter-spacing:0.1rem}
.admin-body{display:flex;min-height:100vh}
.admin-sidebar{width:12rem;background:rgba(0,0,0,0.4);border-right:1px solid rgba(255,255,255,0.1);padding:1rem 0.5rem}
.sidebar-item{display:block;width:100%;padding:0.75rem 1rem;background:transparent;border:none;border-radius:0.5rem;color:#94a3b8;text-align:left;cursor:pointer;transition:all 0.2s;margin-bottom:0.25rem}
.sidebar-item.active,.sidebar-item:hover{background:rgba(255,215,0,0.1);color:#ffd700}
.admin-content{flex:1;padding:2rem;overflow-y:auto}
.stat-cards{display:grid;grid-template-columns:repeat(auto-fill,minmax(10rem,1fr));gap:1rem;margin:1rem 0}
.stat-card{padding:1rem;background:#1a2235;border-radius:0.5rem;border:1px solid rgba(255,255,255,0.1)}
.stat-label{font-size:0.75rem;color:#64748b}
.stat-value{font-size:1.5rem;font-weight:700;margin-top:0.25rem}
table{width:100%;border-collapse:collapse;font-size:0.875rem;margin-top:1rem}
th,td{padding:0.75rem;text-align:left;border-bottom:1px solid rgba(255,255,255,0.1)}
th{background:rgba(0,0,0,0.3);color:#94a3b8;font-weight:600}
td{color:#fff}
tr:hover td{background:rgba(255,255,255,0.02)}
@media(max-width:768px){.admin-sidebar{width:auto;min-width:3rem}.admin-sidebar span:last-child{display:none}.stat-cards{grid-template-columns:repeat(2,1fr)}}
</style>
</head>
<body>
<div id="app"></div>
<script src="https://unpkg.com/vue@3.4.15/dist/vue.global.js"></script>
<script src="https://unpkg.com/vue-router@4.2.5/dist/vue-router.global.js"></script>
<script>
const { createApp, ref, computed, onMounted, onUnmounted } = Vue;
const { createRouter, createWebHistory, useRoute, useRouter } = VueRouter;

// API封装
const API_BASE = '';
async function api(url, opts = {}) {
  const res = await fetch(API_BASE + url, {
    headers: { 'Content-Type': 'application/json' },
    ...opts,
    body: opts.body ? JSON.stringify(opts.body) : undefined,
  });
  return res.json();
}

// SSE连接
function connectSSE(userId, roomId, onMessage) {
  const es = new EventSource(\`/api/sse?userId=\${userId}&roomId=\${roomId}\`);
  es.onmessage = (e) => { try { onMessage(JSON.parse(e.data)); } catch(err) {} };
  es.onerror = () => console.log('SSE disconnected');
  return es;
}

// 首页
const HomePage = {
  setup() {
    const router = useRouter();
    const nickname = ref('');
    const user = ref(null);
    const rooms = ref([]);
    const leaderboard = ref([]);
    const showCreate = ref(false);
    const showJoin = ref(false);
    const joinCode = ref('');
    const toast = ref({ show: false, message: '', type: 'info' });
    const blindOpts = [{label:'5/10',sb:5,bb:10},{label:'10/20',sb:10,bb:20},{label:'25/50',sb:25,bb:50}];
    const blindIdx = ref(1);
    const maxPlayers = ref(9);
    const thinkTime = ref(30);

    async function joinAsGuest() {
      if (!nickname.value.trim()) return;
      const data = await api('/api/users/guest', { method: 'POST', body: { nickname: nickname.value } });
      if (data.success) { user.value = data.data; localStorage.setItem('poker_uid', data.data.id); }
    }

    async function loadRooms() {
      const data = await api('/api/rooms');
      if (data.success) rooms.value = data.data;
    }

    async function loadLeaderboard() {
      const data = await api('/api/system/leaderboard');
      if (data.success) leaderboard.value = data.data;
    }

    async function createRoom() {
      const b = blindOpts[blindIdx.value];
      const data = await api('/api/rooms/create', {
        method: 'POST',
        body: { userId: user.value.id, maxPlayers: maxPlayers.value, smallBlind: b.sb, bigBlind: b.bb, thinkTime: thinkTime.value }
      });
      if (data.success) { showToast('创建成功！'); showCreate.value = false; router.push(\`/room/\${data.data.roomCode}\`); }
    }

    async function joinRoom(code) {
      if (!user.value) { showToast('请先设置昵称', 'error'); return; }
      const data = await api('/api/rooms/join', { method: 'POST', body: { userId: user.value.id, roomCode: code } });
      if (data.success) { router.push(\`/room/\${code}\`); }
      else showToast(data.error, 'error');
    }

    function showToast(msg, type = 'info') { toast.value = { show: true, message: msg, type }; setTimeout(() => toast.value.show = false, 3000); }

    onMounted(() => {
      const saved = localStorage.getItem('poker_uid');
      if (saved) { api(\`/api/users/\${saved}\`).then(d => { if (d.data) user.value = d.data; }); }
      loadRooms(); loadLeaderboard();
    });

    return { nickname, user, rooms, leaderboard, showCreate, showJoin, joinCode, toast, blindOpts, blindIdx, maxPlayers, thinkTime, joinAsGuest, createRoom, joinRoom, showToast };
  },
  template: \`<div>
    <div class="header">
      <div class="logo">&#127137;</div>
      <div class="title">德州扑克</div>
      <div class="subtitle">实时多人对战</div>
    </div>
    <div class="page">
      <div v-if="!user" class="card">
        <h3 style="margin-bottom:0.75rem">设置昵称</h3>
        <input v-model="nickname" class="input" placeholder="输入昵称" maxlength="16" @keyup.enter="joinAsGuest">
        <button class="btn btn-primary" style="margin-top:0.75rem;width:100%" @click="joinAsGuest">进入游戏</button>
      </div>
      <div v-else>
        <div class="card" style="display:flex;align-items:center;gap:0.75rem">
          <div style="width:3rem;height:3rem;border-radius:50%;background:linear-gradient(135deg,#374151,#1f2937);display:flex;align-items:center;justify-content:center;font-size:1.5rem;font-weight:700">{{user.nickname[0]}}</div>
          <div><div style="font-weight:600">{{user.nickname}}</div><div style="color:#ffd700;font-size:0.875rem">筹码: {{user.chips}}</div></div>
        </div>
        <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:0.5rem;margin:1rem 0">
          <button class="btn btn-primary" style="flex-direction:column;padding:1rem 0.5rem" @click="showCreate=true">
            <span style="font-size:1.5rem">&#127922;</span><span style="font-size:0.75rem;margin-top:0.25rem">创建房间</span>
          </button>
          <button class="btn btn-secondary" style="flex-direction:column;padding:1rem 0.5rem" @click="showJoin=true">
            <span style="font-size:1.5rem">&#128233;</span><span style="font-size:0.75rem;margin-top:0.25rem">加入房间</span>
          </button>
          <button class="btn btn-secondary" style="flex-direction:column;padding:1rem 0.5rem" @click="loadRooms">
            <span style="font-size:1.5rem">&#127918;</span><span style="font-size:0.75rem;margin-top:0.25rem">刷新列表</span>
          </button>
        </div>
        <h3 style="margin:1rem 0 0.5rem">可用房间</h3>
        <div class="room-list">
          <div v-for="r in rooms" :key="r.id" class="room-item" @click="joinRoom(r.room_code)">
            <div style="display:flex;justify-content:space-between;align-items:center">
              <span class="room-code">{{r.room_code}}</span>
              <span style="font-size:0.75rem;color:#94a3b8">{{r.current_players}}/{{r.max_players}}人</span>
            </div>
            <div style="font-size:0.75rem;color:#64748b;margin-top:0.25rem">盲注 {{r.small_blind}}/{{r.big_blind}}</div>
          </div>
          <div v-if="rooms.length===0" style="text-align:center;color:#64748b;padding:2rem">暂无房间，创建一个吧！</div>
        </div>
        <h3 style="margin:1rem 0 0.5rem">&#127942; 排行榜</h3>
        <div class="room-list">
          <div v-for="(u,i) in leaderboard" :key="u.id" class="room-item" style="display:flex;align-items:center;gap:0.75rem">
            <span style="width:1.5rem;text-align:center;font-weight:700" :style="i<3?'color:#ffd700':''">{{i+1}}</span>
            <div style="width:2rem;height:2rem;border-radius:50%;background:linear-gradient(135deg,#374151,#1f2937);display:flex;align-items:center;justify-content:center;font-weight:600">{{u.nickname[0]}}</div>
            <span style="flex:1">{{u.nickname}}</span>
            <span style="color:#ffd700;font-weight:600">{{u.chips}}</span>
          </div>
        </div>
      </div>
    </div>
    <div v-if="showCreate" style="position:fixed;inset:0;background:rgba(0,0,0,0.8);display:flex;align-items:center;justify-content:center;padding:2rem;z-index:100" @click.self="showCreate=false">
      <div class="card" style="width:100%;max-width:24rem">
        <h3 style="margin-bottom:1rem;text-align:center">创建房间</h3>
        <div style="margin-bottom:0.75rem">
          <label style="font-size:0.875rem;color:#94a3b8;display:block;margin-bottom:0.25rem">盲注</label>
          <div style="display:flex;gap:0.5rem;flex-wrap:wrap">
            <button v-for="(b,i) in blindOpts" :key="i" class="btn" :class="blindIdx===i?'btn-primary':'btn-secondary'" style="font-size:0.875rem;padding:0.5rem 0.75rem" @click="blindIdx=i">{{b.label}}</button>
          </div>
        </div>
        <div style="margin-bottom:0.75rem">
          <label style="font-size:0.875rem;color:#94a3b8;display:block;margin-bottom:0.25rem">最大人数: {{maxPlayers}}</label>
          <input type="range" v-model.number="maxPlayers" min="2" max="9" class="input" style="padding:0">
        </div>
        <div style="display:flex;gap:0.5rem">
          <button class="btn btn-secondary" style="flex:1" @click="showCreate=false">取消</button>
          <button class="btn btn-primary" style="flex:1" @click="createRoom">创建</button>
        </div>
      </div>
    </div>
    <div v-if="showJoin" style="position:fixed;inset:0;background:rgba(0,0,0,0.8);display:flex;align-items:center;justify-content:center;padding:2rem;z-index:100" @click.self="showJoin=false">
      <div class="card" style="width:100%;max-width:24rem">
        <h3 style="margin-bottom:1rem;text-align:center">加入房间</h3>
        <input v-model="joinCode" class="input" placeholder="输入6位房间号" maxlength="6" style="text-transform:uppercase;font-size:1.5rem;text-align:center;letter-spacing:0.25rem;margin-bottom:0.75rem">
        <div style="display:flex;gap:0.5rem">
          <button class="btn btn-secondary" style="flex:1" @click="showJoin=false">取消</button>
          <button class="btn btn-primary" style="flex:1" @click="joinRoom(joinCode);showJoin=false">加入</button>
        </div>
      </div>
    </div>
    <div v-if="toast.show" class="toast" :class="toast.type">{{toast.message}}</div>
  </div>\`
};

// 房间页
const RoomPage = {
  setup() {
    const route = useRoute(); const router = useRouter();
    const roomCode = route.params.roomCode;
    const room = ref(null); const players = ref([]); const userId = ref(parseInt(localStorage.getItem('poker_uid')||'0'));
    const es = ref(null);

    async function loadRoom() {
      const data = await api(\`/api/rooms/code/\${roomCode}\`);
      if (data.success) room.value = data.data;
    }
    async function loadPlayers() {
      if (!room.value) return;
      const data = await api(\`/api/rooms/\${room.value.id}/players\`);
      if (data.success) players.value = data.data;
    }
    async function startGame() {
      const data = await api('/api/game/start', { method: 'POST', body: { roomId: room.value.id } });
      if (data.success) { showToast('游戏开始！'); router.push(\`/game/\${room.value.id}?code=\${roomCode}\`); }
    }
    function showToast(msg, type = 'info') {
      const el = document.createElement('div'); el.className = \`toast \${type}\`; el.textContent = msg;
      document.body.appendChild(el); setTimeout(() => el.remove(), 3000);
    }
    onMounted(() => { loadRoom().then(loadPlayers); es.value = connectSSE(userId.value, 0, (msg) => { if (msg.type === 'game_started') router.push(\`/game/\${room.value.id}?code=\${roomCode}\`); }); });
    onUnmounted(() => { if (es.value) es.value.close(); });
    return { roomCode, room, players, startGame, userId };
  },
  template: \`<div class="page">
    <div style="display:flex;align-items:center;gap:0.75rem;margin-bottom:1rem">
      <button class="btn btn-secondary" style="padding:0.5rem 0.75rem" @click="$router.back()">&#8592;</button>
      <div><div style="font-size:1.25rem;font-weight:700;color:#ffd700;letter-spacing:0.1rem">{{roomCode}}</div><div style="font-size:0.75rem;color:#64748b">{{room?.status==='waiting'?'等待中':'游戏中'}}</div></div>
    </div>
    <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:0.75rem">
      <div v-for="seat in 9" :key="seat-1" style="aspect-ratio:1;display:flex;align-items:center;justify-content:center;background:rgba(255,255,255,0.03);border:1px solid rgba(255,255,255,0.06);border-radius:0.75rem">
        <div v-if="players.find(p=>p.seat_number===seat-1)" style="text-align:center">
          <div style="width:2.5rem;height:2.5rem;border-radius:50%;background:linear-gradient(135deg,#374151,#1f2937);display:flex;align-items:center;justify-content:center;font-size:1.2rem;font-weight:700;margin:0 auto">{{players.find(p=>p.seat_number===seat-1)?.user_id}}</div>
          <div style="font-size:0.75rem;margin-top:0.25rem">{{players.find(p=>p.seat_number===seat-1)?.status}}</div>
        </div>
        <div v-else style="text-align:center;color:#64748b"><span style="font-size:1.5rem">+</span><div style="font-size:0.75rem">空位</div></div>
      </div>
    </div>
    <div style="position:fixed;bottom:0;left:0;right:0;padding:1rem;background:linear-gradient(to top,rgba(0,0,0,0.95),transparent)">
      <button class="btn btn-primary" style="width:100%" @click="startGame">开始游戏</button>
    </div>
  </div>\`
};

// 游戏页
const GamePage = {
  setup() {
    const route = useRoute(); const router = useRouter();
    const roomId = parseInt(route.params.roomId);
    const userId = parseInt(localStorage.getItem('poker_uid')||'0');
    const gameState = ref(null); const myCards = ref([]); const es = ref(null); const toast = ref({show:false,msg:'',type:'info'});

    function onSSE(msg) {
      if (msg.type === 'state_update' || msg.type === 'game_started') gameState.value = msg.state;
      if (msg.type === 'hand_finished') { gameState.value = msg.state; showToast('牌局结束！', 'success'); }
    }

    async function sendAction(action, amount) {
      const data = await api('/api/game/action', { method: 'POST', body: { roomId, userId, action, amount } });
      if (data.success && data.state) gameState.value = data.state;
    }

    async function loadState() {
      const data = await api(\`/api/game/state/\${roomId}\`);
      if (data.success) gameState.value = data.data;
    }

    function showToast(msg, type='info') { toast.value = {show:true,msg,type}; setTimeout(()=>toast.value.show=false,3000); }

    function formatCard(c) { const s={'s':'\u2660','h':'\u2665','d':'\u2666','c':'\u2663'}; return c?c[0]+(s[c[1]]||c[1]):''; }
    function formatChips(n) { if(!n)return'0'; if(n>=10000)return(n/10000).toFixed(1)+'万'; if(n>=1000)return(n/1000).toFixed(1)+'k'; return n+''; }

    const myPlayer = computed(() => gameState.value?.players?.find(p=>p.userId===userId));
    const isMyTurn = computed(() => gameState.value?.currentSeat === myPlayer.value?.seat);
    const canCheck = computed(() => { if(!isMyTurn.value||!myPlayer.value)return false; return myPlayer.value.bet===gameState.value?.currentBet; });
    const callAmt = computed(() => { if(!myPlayer.value)return 0; return Math.min((gameState.value?.currentBet||0)-myPlayer.value.bet, myPlayer.value.chips); });

    function seatStyle(seat, total=9) {
      const adj = (seat - (myPlayer.value?.seat||0) + total) % total;
      const angles = {0:[50,82],1:[78,70],2:[92,45],3:[88,22],4:[72,10],5:[50,8],6:[28,10],7:[12,22],8:[8,45]};
      const [x,y] = angles[adj]||[50,82];
      return {left:x+'%',top:y+'%',transform:'translate(-50%,-50%)'};
    }

    onMounted(() => { loadState(); es.value = connectSSE(userId, roomId, onSSE); });
    onUnmounted(() => { if(es.value)es.value.close(); });

    return { gameState, myCards, toast, isMyTurn, canCheck, callAmt, myPlayer, sendAction, seatStyle, formatCard, formatChips };
  },
  template: \`<div style="width:100%;height:100%;display:flex;flex-direction:column">
    <div style="display:flex;justify-content:space-between;align-items:center;padding:0.5rem 1rem">
      <button class="btn btn-secondary" style="padding:0.5rem 0.75rem;font-size:0.875rem" @click="$router.push('/')">&#8592; 退出</button>
      <div style="text-align:center"><div style="font-size:0.75rem;color:#64748b">第{{gameState?.handNumber||0}}手</div><div style="color:#ffd700;font-weight:700">底池 {{formatChips(gameState?.pot||0)}}</div></div>
      <div></div>
    </div>
    <div style="flex:1;position:relative">
      <div class="table-surface" style="margin:0 0.5rem">
        <div>
          <div class="community-cards">
            <div v-for="(c,i) in gameState?.communityCards||[]" :key="i" class="poker-card" :class="c&&'shdc'.includes(c[1])?'red':''">{{formatCard(c)}}</div>
            <div v-for="i in (5-(gameState?.communityCards?.length||0))" :key="'e'+i" class="poker-card back"></div>
          </div>
          <div style="text-align:center;font-size:0.75rem;color:#94a3b8;margin-top:0.5rem">
            {{gameState?.phase==='preflop'?'翻牌前':gameState?.phase==='flop'?'翻牌':gameState?.phase==='turn'?'转牌':gameState?.phase==='river'?'河牌':gameState?.phase==='showdown'?'摊牌':gameState?.phase==='finished'?'已结束':'等待中'}}
          </div>
        </div>
        <div v-for="p in gameState?.players||[]" :key="p.seat" class="player-seat" :class="{active:p.seat===gameState?.currentSeat}" :style="seatStyle(p.seat)">
          <div class="player-avatar">{{p.nickname[0]}}</div>
          <div class="player-name">{{p.nickname}}</div>
          <div class="player-chips">{{formatChips(p.chips)}}</div>
          <div v-if="p.bet>0" style="font-size:0.75rem;color:#ffd700">{{formatChips(p.bet)}}</div>
        </div>
      </div>
    </div>
    <div v-if="myPlayer" style="padding:0.5rem 1rem;background:rgba(0,0,0,0.8)">
      <div style="display:flex;justify-content:center;gap:0.5rem;margin-bottom:0.5rem">
        <div class="poker-card" style="width:3rem;height:4.2rem;font-size:2rem">{{formatCard(myPlayer.holeCards?.[0])||'?'}}</div>
        <div class="poker-card" style="width:3rem;height:4.2rem;font-size:2rem">{{formatCard(myPlayer.holeCards?.[1])||'?'}}</div>
      </div>
      <div class="action-bar">
        <button class="action-btn fold-btn" @click="sendAction('fold')">弃牌</button>
        <button v-if="canCheck" class="action-btn check-btn" @click="sendAction('check')">过牌</button>
        <button v-else class="action-btn call-btn" @click="sendAction('call')">跟注 {{formatChips(callAmt)}}</button>
        <button class="action-btn raise-btn" @click="sendAction('raise', Math.min(callAmt+gameState?.bigBlind*2,myPlayer.chips))">加注</button>
        <button class="action-btn allin-btn" @click="sendAction('all_in')">全下</button>
      </div>
    </div>
    <div v-if="gameState?.winners?.length" style="position:fixed;top:50%;left:50%;transform:translate(-50%,-50%);background:rgba(0,0,0,0.95);padding:2rem;border-radius:1rem;text-align:center;border:2px solid #ffd700;z-index:100">
      <div style="font-size:2rem;margin-bottom:1rem">&#127942;</div>
      <div style="font-size:1.25rem;font-weight:700;color:#ffd700;margin-bottom:0.5rem">牌局结束</div>
      <div v-for="w in gameState.winners" :key="w.seat">
        {{gameState.players.find(p=>p.seat===w.seat)?.nickname}} 赢得 {{formatChips(w.winAmount)}}
        <div v-if="w.hand" style="color:#66bb6a">{{w.hand.name}}</div>
      </div>
    </div>
    <div v-if="toast.show" class="toast" :class="toast.type">{{toast.msg}}</div>
  </div>\`
};

// 管理后台
const AdminLoginPage = {
  setup() {
    const router = useRouter();
    const username = ref(''); const password = ref(''); const error = ref('');
    async function login() {
      const data = await api('/api/admin/login', { method: 'POST', body: { username: username.value, password: password.value } });
      if (data.success) { localStorage.setItem('admin_token', data.data.token); router.push('/admin/dashboard'); }
      else error.value = data.error;
    }
    return { username, password, error, login };
  },
  template: \`<div style="min-height:100vh;display:flex;align-items:center;justify-content:center;background:linear-gradient(135deg,#0a0e17,#111827);padding:2rem">
    <div class="card" style="width:100%;max-width:20rem;padding:2rem">
      <div style="text-align:center;margin-bottom:1.5rem">
        <div style="font-size:2rem">&#128272;</div>
        <h2 style="background:linear-gradient(135deg,#ffd700,#ff8f00);-webkit-background-clip:text;-webkit-text-fill-color:transparent">管理后台</h2>
      </div>
      <div style="display:flex;flex-direction:column;gap:0.75rem">
        <input v-model="username" class="input" placeholder="用户名">
        <input v-model="password" type="password" class="input" placeholder="密码">
        <button class="btn btn-primary" @click="login" style="width:100%">登录</button>
        <div v-if="error" style="color:#ef5350;font-size:0.875rem;text-align:center">{{error}}</div>
      </div>
    </div>
  </div>\`
};

const AdminDashboardPage = {
  setup() {
    const router = useRouter();
    const tab = ref('dashboard');
    const stats = ref({}); const users = ref([]); const rooms = ref([]); const configs = ref([]); const audit = ref([]);

    async function loadAll() {
      const s = await api('/api/admin/dashboard'); if(s.success)stats.value=s.data.stats;
      const u = await api('/api/admin/users'); if(u.success)users.value=u.data;
      const r = await api('/api/admin/rooms'); if(r.success)rooms.value=r.data;
      const c = await api('/api/admin/configs'); if(c.success)configs.value=c.data;
      const a = await api('/api/admin/audit/chips'); if(a.success)audit.value=a.data;
    }

    async function disbandRoom(id) { if(!confirm('确认解散?'))return; await api(\`/api/admin/rooms/\${id}/disband\`,{method:'POST'}); loadAll(); }

    function logout() { localStorage.removeItem('admin_token'); router.push('/admin'); }

    onMounted(() => { if(!localStorage.getItem('admin_token')){router.push('/admin');return;} loadAll(); });

    return { tab, stats, users, rooms, configs, audit, disbandRoom, logout, formatDate: d=>d?new Date(d).toLocaleString('zh-CN'):'-' };
  },
  template: \`<div>
    <div style="display:flex;justify-content:space-between;align-items:center;padding:0.75rem 1.5rem;background:rgba(0,0,0,0.6);border-bottom:1px solid rgba(255,255,255,0.1)">
      <div style="display:flex;align-items:center;gap:0.5rem"><span style="font-size:1.25rem">&#128272;</span><span style="font-weight:700">管理后台</span></div>
      <button @click="logout" style="background:rgba(239,83,80,0.15);border:1px solid rgba(239,83,80,0.3);color:#ef5350;padding:0.35rem 0.75rem;border-radius:0.5rem;cursor:pointer">退出</button>
    </div>
    <div class="admin-body">
      <div class="admin-sidebar">
        <button v-for="t in [{k:'dashboard',l:'仪表盘',i:'&#128202;'},{k:'users',l:'用户管理',i:'&#128101;'},{k:'audit',l:'筹码审计',i:'&#128203;'},{k:'rooms',l:'房间监控',i:'&#127970;'},{k:'config',l:'系统配置',i:'&#9889;'}]" :key="t.k" class="sidebar-item" :class="{active:tab===t.k}" @click="tab=t.k">
          <span>{{t.i}}</span><span>{{t.l}}</span>
        </button>
      </div>
      <div class="admin-content">
        <div v-if="tab==='dashboard'">
          <h2 style="margin-bottom:1rem">数据概览</h2>
          <div class="stat-cards">
            <div v-for="(v,k) in {total_users:'总用户',active_rooms:'活跃房间',playing_rooms:'进行中',total_hands:'总局数'}" :key="k" class="stat-card">
              <div class="stat-label">{{v}}</div>
              <div class="stat-value" style="color:#ffd700">{{stats[k]||0}}</div>
            </div>
          </div>
        </div>
        <div v-if="tab==='users'">
          <h2 style="margin-bottom:1rem">用户管理</h2>
          <table>
            <thead><tr><th>ID</th><th>昵称</th><th>筹码</th><th>局数</th><th>胜局</th></tr></thead>
            <tbody><tr v-for="u in users" :key="u.id"><td>{{u.id}}</td><td>{{u.nickname}}</td><td style="color:#ffd700">{{u.chips}}</td><td>{{u.total_played}}</td><td>{{u.total_won}}</td></tr></tbody>
          </table>
        </div>
        <div v-if="tab==='audit'">
          <h2 style="margin-bottom:1rem">筹码审计</h2>
          <table>
            <thead><tr><th>用户</th><th>类型</th><th>金额</th><th>余额</th></tr></thead>
            <tbody><tr v-for="a in audit" :key="a.id"><td>{{a.user_id}}</td><td>{{a.transaction_type}}</td><td :style="a.amount>0?'color:#66bb6a':'color:#ef5350'">{{a.amount>0?'+':''}}{{a.amount}}</td><td>{{a.balance_after}}</td></tr></tbody>
          </table>
        </div>
        <div v-if="tab==='rooms'">
          <h2 style="margin-bottom:1rem">房间监控</h2>
          <table>
            <thead><tr><th>ID</th><th>房间号</th><th>房主</th><th>状态</th><th>人数</th><th>操作</th></tr></thead>
            <tbody><tr v-for="r in rooms" :key="r.id"><td>{{r.id}}</td><td style="color:#ffd700;font-weight:700">{{r.room_code}}</td><td>{{r.host_id}}</td><td><span style="padding:0.15rem 0.5rem;border-radius:0.25rem;font-size:0.75rem" :style="r.status==='playing'?'background:rgba(76,175,80,0.15);color:#81c784':r.status==='waiting'?'background:rgba(33,150,243,0.15);color:#64b5f6':'background:rgba(158,158,158,0.15);color:#bdbdbd'">{{r.status}}</span></td><td>{{r.current_players}}/{{r.max_players}}</td><td><button @click="disbandRoom(r.id)" style="background:rgba(239,83,80,0.15);border:1px solid rgba(239,83,80,0.3);color:#ef5350;padding:0.25rem 0.5rem;border-radius:0.25rem;cursor:pointer;font-size:0.75rem">解散</button></td></tr></tbody>
          </table>
        </div>
        <div v-if="tab==='config'">
          <h2 style="margin-bottom:1rem">系统配置</h2>
          <div v-for="c in configs" :key="c.id" style="display:flex;justify-content:space-between;align-items:center;padding:0.75rem;background:#1a2235;border-radius:0.5rem;margin-bottom:0.5rem;border:1px solid rgba(255,255,255,0.1)">
            <div><div style="font-weight:600">{{c.config_key}}</div><div style="font-size:0.75rem;color:#64748b">{{c.description}}</div></div>
            <div style="color:#ffd700;font-weight:600">{{c.config_value}}</div>
          </div>
        </div>
      </div>
    </div>
  </div>\`
};

// 路由
const router = createRouter({
  history: createWebHistory(),
  routes: [
    { path: '/', component: HomePage },
    { path: '/room/:roomCode', component: RoomPage },
    { path: '/game/:roomId', component: GamePage },
    { path: '/admin', component: AdminLoginPage },
    { path: '/admin/dashboard', component: AdminDashboardPage },
  ]
});

createApp({}).use(router).mount('#app');
</script>
</body>
</html>`;
}

// ============================================================
// 启动服务器
// ============================================================
const server = http.createServer((req, res) => {
  try { route(req, res); } catch (e) { console.error(e); res.writeHead(500); res.end('Error'); }
});

server.listen(PORT, () => {
  console.log(`
========================================
  \u5fb7\u5dde\u6251\u514b\u670d\u52a1\u5668\u5df2\u542f\u52a8
  http://localhost:${PORT}
  \u7ba1\u7406\u540e\u53f0: http://localhost:${PORT}/admin
  \u9ed8\u8ba4\u7ba1\u7406\u5458: admin / admin123
========================================
  `);
});
