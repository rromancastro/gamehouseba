// Observed prices are not an official tariff. Exclude promotions and events.
export function observedPrices(rows, year) {
  const groups = [2, 3, 4, 5, 6];
  const entries = Array.from({length:13},(_,i) => {
    const key = i === 0 ? (year-1)+'-12' : year + '-' + String(i).padStart(2,'0');
    const values = groups.map(size => {
      const counts = new Map();
      for (const row of rows) {
        if (!row.date.startsWith(key) || row.canceled || row.accepted === 0 || row.accepted === false || row.no_show || row.is_event || row.promotion_name?.trim() || row.participants_count !== size || row.gross == null || row.gross <= 0) continue;
        const price = Math.round(row.gross / size);
        const previous = counts.get(price) || {count:0,last:''};
        counts.set(price,{count:previous.count+1,last:row.date > previous.last ? row.date : previous.last});
      }
      const winner = [...counts].sort((a,b) => b[1].count-a[1].count || b[1].last.localeCompare(a[1].last) || b[0]-a[0])[0];
      return winner ? winner[0]/100 : null;
    });
    return {key,values};
  });
  return {groups,months:entries.slice(1),previousDecember:entries[0].values};
}
