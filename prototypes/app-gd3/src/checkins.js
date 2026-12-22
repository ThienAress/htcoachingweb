import { coachCopy as text } from "./coach-copy.js";
import { lanSessions, today } from "./sessions.js";
import { targets } from "./transitions.js";

function clients() {
  const details = [
    ["MQ", 12, 3, "09:30"], ["TH", 12, 10, "17:30"], ["LA", 24, 7, "07:00"],
    ["GB", 24, 6], ["NM", 12, 1], ["TM", 12, 0],
  ];
  return details.map(([id, total, left, time], index) => ({
    id, total, left, time, name: text.customers[index], confirmed: id !== "TM",
  }));
}

export function checkinToday(coach, client) {
  return coach.records.find(record => record.client === client && record.date === today);
}

// Keep the saved receipt intact until the queued edit succeeds.
export function visibleCheckin(coach, record) {
  const edit = coach.pending.findLast(item => item.editing === record);
  if (!edit) return record;
  return { ...record, groups: [...edit.groups], note: edit.note, queued: true };
}

export function newForm(coach, client, editing, from = targets.checkins) {
  const previous = checkinToday(coach, client);
  const initial = editing && visibleCheckin(coach, editing);
  const form = {
    request: ++coach.sequence, client, editing, from, previous,
    groups: new Set(initial?.groups), note: initial?.note ?? "", time: editing?.time ?? "09:32",
  };
  coach.form = form;
  if (editing) return targets.checkin;
  if (client.left === 1) return targets.lastSession;
  return previous ? targets.alreadyToday : targets.checkin;
}

// An attempt belongs to one form, even when its delivery is deferred.
export function applyCheckin(coach, form, reject) {
  if (coach.processed.has(form.request)) return;
  coach.processed.add(form.request);
  const { client, editing, time, note } = form;
  if (reject || !client.confirmed || (!editing && !client.left)) return targets.rejected;
  const groups = [...form.groups];
  if (editing) {
    Object.assign(editing, { groups, note });
    return form.from === targets.checkedIn ? targets.checkins : form.from;
  }
  client.left--;
  const record = { id: form.request, client, time, date: today, groups, note, left: client.left, author: form.author };
  coach.records.unshift(record);
  coach.last = record;
  coach.search = "";
  return targets.checkedIn;
}

export function createCoach(route) {
  const customers = clients();
  const [quan, ha, lan, bao, mai] = customers;
  const [latest, ...earlier] = lanSessions(lan);
  const coach = {
    customers, pending: [], processed: new Set(), sequence: 0, deleting: route === targets.adminDetail,
    search: route === targets.search ? text.example : "",
    records: [
      latest,
      { client: ha, date: "13/12/2026", time: "17:40", groups: [1], note: "", left: ha.left },
      { client: bao, date: "13/12/2026", time: "08:15", groups: [6], note: "", left: bao.left },
      ...earlier,
    ].map((record, index) => ({ ...record, id: -1 - index })),
  };
  if (route.startsWith("h02-")) {
    const client = route === targets.alreadyToday ? lan : route === targets.checkin ? quan : mai;
    newForm(coach, client);
    if (route === targets.lastSession) coach.form.groups = new Set([2, 5]);
    if (route === targets.alreadyToday) coach.form.groups.add(0);
  }
  if ([targets.checkedIn, targets.offlineCheckins, targets.history, targets.sessionDetail, targets.adminDetail].includes(route)) {
    newForm(coach, quan);
    coach.form.groups = new Set([2, 5]);
    coach.form.note = text.sample;
    if (route === targets.offlineCheckins) coach.pending.push(coach.form);
    else {
      applyCheckin(coach, coach.form, false);
      coach.selected = coach.last;
    }
  }
  return coach;
}
