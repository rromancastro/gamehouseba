# Ocupación y capacidad

La sección usa el mes y la sede seleccionados en el dashboard. Para el mes actual
cuenta desde el día 1 hasta el final de hoy en Buenos Aires, incluidos los turnos
que todavía no comenzaron. Para meses anteriores cuenta el mes completo.

- Capacidad: un turno por sala y hora de inicio, sin multiplicar por jugadores.
- Reservados: reservas activas aceptadas, incluidas las marcadas como ausencia.
- Abiertos: reservados más disponibles sin reservar.
- Bloqueados: horarios cerrados, bloqueados o sin disponibilidad que no tienen
  una reserva activa. Una reserva activa prevalece sobre un cierre del calendario.
- Ocupación: reservados / abiertos. Los bloqueos no entran en el denominador.
- La marca de objetivo usa la meta mensual configurable del dashboard, sin prorrateo.

Las salas se ordenan por ocupación descendente. La matriz semanal usa el mismo
período y agrupa por la fecha local del turno. Los porcentajes totales se calculan
sumando reservas y capacidad, sin promediar porcentajes entre salas.

El análisis de franjas agrupa lunes a jueves, viernes y sábado/domingo, y divide
los horarios de inicio en antes de las 14, 14 a 18, 18 a 21 y desde las 21.
Solo compara franjas con al menos cuatro turnos abiertos. Los colores usan los
umbrales del PDF: verde desde 50%, amarillo desde 30% y rojo por debajo de 30%.
Las recomendaciones se recalculan con cada período y requieren evaluación operativa.

Se reutilizan las capturas de disponibilidad y reservas del dashboard. No se
consulta Bookeo al abrir la sección. Si falta cobertura, no se publican porcentajes
ni recomendaciones para las salas afectadas. Los meses reconstruidos conservan
las limitaciones de las capturas históricas existentes.
