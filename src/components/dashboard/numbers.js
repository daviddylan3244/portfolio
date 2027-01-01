// The dashboard's numbers for a period, from what the server counted for every day and for
// every month that is over (server/tally.mjs).
import { kindOf } from '../../utils/codeRules.mjs';
import {
    dateOf, dayOf, daysAfter, daysFrom, hourOf, monthName, monthOf, weekdayOf, yearTo,
} from '../../utils/days.mjs';
import { hourName } from './words';

export const PERIODS = ['Today', 'Week', 'Month', 'Year'];
const WEEK = 1;
export const MONTH = 2;
export const YEAR = 3;
const SPAN = [1, 7, 30];
const HOURS = Array.from({ length: 24 }, (_, hour) => hour);

const addUp = (lists) => {
    const sum = {};
    lists.forEach((list) => Object.entries(list).forEach(([name, much]) => {
        sum[name] = (sum[name] || 0) + much;
    }));
    return sum;
};
const total = (values) => values.reduce((sum, much) => sum + much, 0);
const byMost = (list) => Object.entries(list).sort((one, other) => other[1] - one[1]);
const personOf = ({ at, visitor }) => `${dayOf(at)} ${visitor}`;
const people = (list) => new Set(list.map(personOf)).size;

export const createNumbers = (data) => {
    const daysOf = (period, back = 0) => {
        const last = daysAfter(data.day, -back * SPAN[period]);
        return daysFrom(daysAfter(last, 1 - SPAN[period]), last);
    };
    // A year is this month, day by day, and the eleven before it.
    const months = yearTo(data.day);
    const thisMonth = months.at(-1);
    // [day or month, what was counted]
    const counted = (period, back) => (period === YEAR ? [
        ...months.map((month) => [month, data.months?.[month]]),
        ...daysFrom(`${thisMonth}-01`, data.day).map((day) => [thisMonth, data.days[day]]),
    ] : daysOf(period, back).map((day) => [day, data.days[day]])).filter(([, tally]) => tally);
    const tallies = (period, back) => counted(period, back).map(([, tally]) => tally);
    // How it was in the time before, if everything was counted then already.
    const against = (period, count) => {
        if (period === YEAR || daysOf(period, 1)[0] < data.since) return null;
        const [now, before] = [count(tallies(period)), count(tallies(period, 1))];
        if (!period) return { words: `yesterday ${before}` };
        if (now === before) return { words: 'same as before' };
        return now > before
            ? { words: `▲ ${now - before} more`, up: true }
            : { words: `▼ ${before - now} fewer` };
    };
    const count = (period, get) => {
        const sum = (list) => total(list.map(get));
        return { much: sum(tallies(period)), than: against(period, sum) };
    };

    // A chart has a column for every hour of today, every day of a week or a month, or every
    // month of a year.
    const keysOf = (period) => {
        if (!period) return HOURS;
        return period === YEAR ? months : daysOf(period);
    };
    const columns = (period) => {
        const keys = keysOf(period);
        if (!period) return { names: keys.map(hourName), ends: ['12 AM', 'midnight'], per: 'hour' };
        if (period === YEAR) {
            const labels = keys.map(monthName);
            return { names: keys.map((key, i) => `${labels[i]} ${key.slice(0, 4)}`), labels, per: 'month' };
        }
        const names = [...keys.slice(0, -1).map(dateOf), 'Today'];
        const labels = period === WEEK && [...keys.slice(0, -1).map(weekdayOf), 'Today'];
        return {
            names, labels, ends: [names[0], 'Today'], per: 'day',
        };
    };
    // The bars of a chart that has only one sort of things.
    const overTime = (period, hours, much) => {
        const sums = new Map(keysOf(period).map((key) => [key, 0]));
        if (period) counted(period).forEach(([key, tally]) => sums.set(key, sums.get(key) + much(tally)));
        else Object.entries(hours(data.days[data.day]) || {}).forEach(([hour, one]) => sums.set(Number(hour), one));
        return [...sums.values()].map((one) => (one ? [{ much: one }] : []));
    };
    // These codes or files for every column of a chart. In each of them those of one sort are
    // together, and the sorts are always in the same order: the one with the most comes first.
    const split = (period, list, sortOf) => {
        const keyOf = (period === YEAR && monthOf) || (period ? dayOf : hourOf);
        const columnsOf = new Map(keysOf(period).map((key) => [key, {}]));
        list.forEach((one) => {
            const sorts = columnsOf.get(keyOf(one.at));
            if (sorts) (sorts[sortOf(one)] ||= []).push(one);
        });
        const order = byMost(addUp(list.map((one) => ({ [sortOf(one)]: 1 })))).map(([sort]) => sort);
        return [...columnsOf.values()].map((sorts) => order.filter((sort) => sorts[sort]).map((sort) => sorts[sort]));
    };
    const listed = (period, name) => (
        tallies(period).flatMap((day) => day[name]).sort((one, other) => other.at - one.at)
    );
    const photosOf = (tally) => Object.values(tally.photos);

    const photos = (period) => {
        const all = new Map();
        tallies(period).forEach((tally) => Object.entries(tally.photos).forEach(([number, one]) => {
            const sum = all.get(number) || { number, opened: 0, by: 0, seen: 0, seconds: 0 };
            ['opened', 'by', 'seen', 'seconds'].forEach((name) => { sum[name] += one[name] || 0; });
            all.set(number, sum);
        }));
        return [...all.values()].filter(({ opened }) => opened);
    };

    return {
        columns,
        split,
        visitors: (period) => count(period, (day) => day.visitors),
        opened: (period) => count(period, (day) => total(photosOf(day).map((one) => one.opened || 0))),
        inCarts: (period) => count(period, (day) => total(Object.values(day.carts).map((one) => one.count))),
        codesTyped: (period) => count(period, (day) => day.codes.length),
        // All of them, or only photos, designs or software.
        downloads: (period, kind) => count(period, (day) => (
            day.files.filter(({ item }) => !kind || kindOf(item) === kind).length
        )),
        // Since the first of the month, like what is free.
        photosThisMonth: total(daysFrom(`${thisMonth}-01`, data.day).map((day) => (
            (data.days[day]?.files || []).filter(({ item }) => kindOf(item) === 'photos').length
        ))),
        visitorsOverTime: (period) => overTime(period, (day) => day.hours, (day) => day.visitors),
        from: (period) => byMost(addUp(tallies(period).map((day) => day.from))),
        pages: (period) => addUp(tallies(period).map((day) => day.pages)),
        photos,
        codes: (period) => listed(period, 'codes'),
        files: (period) => listed(period, 'files'),
        // Every visit, the newest first (server/tally.mjs).
        visits: (period) => tallies(period).flatMap(({ visits = [] }) => visits).sort((one, other) => other.at - one.at),
        // The AIs that opened a page: how often which one opened what, and their last visits.
        ais: (period) => {
            const days = tallies(period);
            const counts = days.flatMap(({ ais = {} }) => Object.entries(ais)).flatMap(([who, pages]) => (
                Object.entries(pages).map(([page, much]) => ({ who, page, much }))
            ));
            const visits = days.flatMap(({ aiVisits = [] }) => aiVisits)
                .map(([at, who, page]) => ({ at, who, page })).sort((one, other) => other.at - one.at);
            return { much: total(counts.map(({ much }) => much)), counts, visits };
        },
        // How many of a list there are of each sort. One that stands for several says how many.
        countBy: (list, sortOf) => byMost(addUp(list.map((one) => ({ [sortOf(one)]: one.much || 1 })))),
        // How many people of a list there were of each sort. Who tried twice is one.
        peopleBy: (list, sortOf) => {
            const sorts = {};
            list.forEach((one) => { (sorts[sortOf(one)] ||= new Set()).add(personOf(one)); });
            return byMost(Object.fromEntries(Object.entries(sorts).map(([name, who]) => [name, who.size])));
        },
        // Everything of the Store that was put in a cart, tried with a code or downloaded.
        wanted: (period) => {
            const carts = addUp(tallies(period).map((day) => (
                Object.fromEntries(Object.entries(day.carts).map(([item, one]) => [item, one.count]))
            )));
            const typed = listed(period, 'codes');
            const got = listed(period, 'files');
            const items = new Set([...Object.keys(carts), ...typed.flatMap(({ cart }) => cart), ...got.map(({ item }) => item)]);
            return [...items].map((id) => ({
                id,
                cart: carts[id] || 0,
                tried: people(typed.filter(({ cart }) => cart.includes(id))),
                got: people(got.filter(({ item }) => item === id)),
            }));
        },
        // One photo that was opened, or one thing that was put in the cart.
        over: (period, kind, id) => {
            const one = (day) => day?.[kind][id];
            const much = (day) => one(day)?.[kind === 'photos' ? 'opened' : 'count'] || 0;
            return {
                time: overTime(period, (day) => one(day)?.hours, much),
                from: byMost(addUp(tallies(period).map((day) => one(day)?.from || {}))),
            };
        },
    };
};
