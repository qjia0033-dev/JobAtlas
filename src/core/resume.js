const str=v=>typeof v==='string'?v.trim():'';
const isObj=v=>!!v&&typeof v==='object'&&!Array.isArray(v);
export function resumeItems(profile) {
  const out = [];
  const add = (kind, list, label) => (Array.isArray(list) ? list : []).forEach((it, i) => {
    if (!isObj(it) || !str(it.description)) return;
    const when = [str(it.start), str(it.end)].filter(Boolean).join(' – ');
    out.push({ kind, index: i, source: `resume:${kind}:${i}`, title: label(it), when, text: str(it.description), hash: hashText(`${kind}|${label(it)}|${str(it.description)}`) });
  });
  add('intern', profile?.intern, (it) => [str(it.company), str(it.position)].filter(Boolean).join(' '));
  add('project', profile?.project, (it) => [str(it.name), str(it.role)].filter(Boolean).join(' · '));
  add('campus', profile?.campus, (it) => [str(it.org), str(it.role)].filter(Boolean).join(' · '));
  return out;
}
export function hashText(s) {
  let h = 0x811c9dc5;
  const t = String(s ?? '');
  for (let i = 0; i < t.length; i++) { h ^= t.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return h.toString(36);
}
const snapFacts = (snap) => (Array.isArray(snap?.facts) ? snap.facts : []).filter(isObj).map((f) => ({
  id: str(f.id), type: str(f.type), title: str(f.title), subtitle: str(f.subtitle), bullets: f.bullets.map(str),
})).filter((f) => f.title);
const factsKey = (facts) => hashText(facts.map((f) => `${f.title}|${f.subtitle}|${f.bullets.join('/')}`).join('\n'));
export function resumeSource(app, profile) {
  const task = isObj(app?.task) ? app.task : {};
  const sub = isObj(task.submitted) ? task.submitted : null;
  const subSnap = isObj(sub?.snapshot) && Array.isArray(sub.snapshot.facts) ? sub.snapshot : null;
  const bound = isObj(task.resume) ? task.resume : null;
  const boundSnap = isObj(bound?.snapshot) && Array.isArray(bound.snapshot.facts) ? bound.snapshot : null;
  const make = (kind, snap, name, id, label) => {
    const facts = snapFacts(snap);
    return { kind, versionId: id, versionName: name, label, facts, key: `${kind}|${id}|${factsKey(facts)}` };
  };
  if (subSnap) {
    const name = str(subSnap.versionName) || str(sub.versionName) || str(subSnap.versionId);
    return make('submitted', subSnap, name, str(subSnap.versionId), `按投递时的简历：${name}`);
  }
  if (boundSnap) {
    const name = str(boundSnap.versionName) || str(bound.versionName) || str(boundSnap.versionId) || str(bound.versionId);
    return make('bound', boundSnap, name, str(boundSnap.versionId) || str(bound.versionId),
      sub ? `按当前绑定的版本：${name}（投递时没有留存简历内容）` : `按当前绑定的版本：${name}（还没投递）`);
  }
  const facts = resumeItems(profile).map((it) => ({ id: it.source, type: it.kind, title: it.title, subtitle: it.when, bullets: [it.text] })).filter((f) => f.title);
  const name = str(bound?.versionName) || str(sub?.versionName);
  const label = name ? `这个任务绑定的简历版本「${name}」没有留存内容，按整份资料出题` : '这个任务没有绑定简历版本，按整份资料出题';
  return { kind: 'profile', versionId: '', versionName: '', label, facts, key: `profile||${factsKey(facts)}` };
}
