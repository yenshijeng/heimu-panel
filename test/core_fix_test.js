var C = require('../core.js'); var ok = 0, bad = 0; function t(c, m) { if (c) ok++; else { bad++; console.log('✗', m); } }
t(C.raidStrength(4) === 50 && C.raidStrength(5) === 60 && C.raidStrength(6) === 60 && C.raidStrength(20) === 60, '襲擊強度封頂 60');
function ng(cls) { return C.newGame('7', { name: 'a', cls: cls || 'warrior' }); }
var S = ng(); S.tut = -1; S.lord.hurt = 1; C.endDay(S); t(S.ap === 2 && S.lord.hurt === 0, '輕傷有人照料：隔天少 1 點 ap=' + S.ap);
S = ng(); S.tut = -1; S.lord.hurt = 2; C.endDay(S); t(S.ap === 2 && S.lord.hurt === 0, '重傷有人照料：只少一天'); C.endDay(S); t(S.ap === 3, '重傷有人照料：第二天恢復');
S = ng(); S.tut = -1; S.post.lilith = C.FOREMEN.filter(function (f) { return f.id === 'lilith'; })[0].posts[1]; S.lord.hurt = 2; C.endDay(S); t(S.ap === 2 && S.lord.hurt === 1, '重傷沒人照料：第一天'); C.endDay(S); t(S.ap === 2 && S.lord.hurt === 0, '重傷沒人照料：第二天');
// 艾莉西亞：找一個會受傷的種子
var found = 0; for (var sd = 1; sd < 4000 && found < 2; sd++) { S = C.newGame(String(sd), { name: 'a', cls: 'warrior' }); S.tut = -1; var rep = C.endDay(S); var m = /艾莉西亞出獵受了(輕|重)傷，要休養 (\d) 天/.exec(JSON.stringify(rep) + S.log.join('')); if (m) { found++; t(S.hurt.alicia === +m[2], '艾莉西亞寫 ' + m[2] + ' 天，隔天早上剩 ' + S.hurt.alicia); var d = 0; while (S.hurt.alicia > 0 && d < 9) { S.hurt.alicia--; d++; } } }
t(found > 0, '有測到艾莉西亞受傷');
console.log(ok + ' 通過，' + bad + ' 失敗');
