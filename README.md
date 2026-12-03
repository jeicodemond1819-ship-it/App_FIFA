# FIFA Career Manager

Versión inicial — interfaz base para gestionar carreras de FIFA.

Run:

```bash
npm install
npm run dev
```

Esto inicia Vite y abre la app en desarrollo.

## Aplicación de escritorio

Para generar los instaladores de Windows sin iniciar un servidor local:

```bash
npm run tauri:build
```

El instalador `.exe` se genera en `src-tauri/target/release/bundle/nsis/` y el instalador `.msi` en `src-tauri/target/release/bundle/msi/`. La aplicación de escritorio incluye la interfaz y los catálogos; los datos de la carrera se guardan en el almacenamiento local de la aplicación.

Al agregar jugadores en una plantilla o en Intereses se puede elegir entre un jugador original (flujo manual) y uno real del catálogo FIFA 22. El catálogo se carga al abrir la búsqueda y sus datos se copian en el formulario de la carrera.

## Ligas, temporadas y Vitrina

En **Ajustes** asigna el país y la liga del club creado. Para un club original, selecciónalo en el catálogo FIFA 22 y el país y la liga se completan automáticamente. Al abrir **Rendimiento**, fija la liga y la temporada con el formato `2024/25`. La liga queda asociada a esa temporada.

Al terminar la temporada, confirma la acción y registra si el equipo ascendió, descendió o se mantuvo. La temporada y su Vitrina quedan en modo de solo lectura; se archivan las estadísticas, se reinician para la siguiente temporada y se crea automáticamente con la liga resultante. Las ligas disponibles y las copas elegibles se basan en `Bases de dato/Lista de Trofeos.docx`; por ejemplo, Papa John’s Trophy solo aparece para League One y League Two. La Copa Internacional Europea está disponible para cualquier club como torneo opcional de pretemporada y no cuenta para los logros de varios trofeos. FIFA World Cup solo se registra en la Vitrina de la selección.

Rendimiento se divide en **Jugadores** y **Equipo**. Equipo muestra la liga, las copas domésticas y las competiciones europeas clasificadas para la temporada. En la liga, los goles a favor se calculan sumando los goles de la plantilla en esa competición; la diferencia y los puntos son derivados. Las estadísticas y resultados de cada competición se conservan al cerrar el torneo, que queda bloqueado individualmente. Al terminar la temporada, también se fijan juntos los datos de jugadores y equipo.

Los resultados de copas se registran partido por partido: la fase, ronda y número de partido se asignan automáticamente según el formato configurado; solo se introducen rival, marcador, duración y penales cuando corresponda. Al terminar una fase de grupos, se indica la posición para avanzar o quedar eliminado; Papa John’s Trophy usa un grupo de tres equipos con dos partidos. Los descensos documentados entre torneos (incluidos los que resultan de perder un play-off UEFA) crean automáticamente el registro de destino en su fase correcta. La Copa Internacional Europea sigue su formato específico: tres partidos de grupo a 90 minutos, selección de posición final (clasifican los dos primeros), semifinal y final a partido único. Los formatos se basan en `Bases de dato/rondas de copas.docx`; las copas de la FA permiten desempate en las rondas configuradas y las semifinales son a partido único. La clasificación de la próxima temporada usa las plazas y fases de entrada documentadas en `Bases de dato/PREMIOS AL GANAR TAL COMPETICION.docx`, incluyendo las ligas europeas medias/menores y Argentina/Brasil; los títulos continentales habilitan también la supercopa correspondiente. Las supercopas nacionales de un partido, como Community Shield, se habilitan para la temporada siguiente si el club ganó la primera división o la copa nacional correspondiente, según los títulos registrados en la Vitrina. Las plazas que dependen de la posición de otros clubes o de un criterio no detallado en los documentos no se asignan automáticamente.

En **Intereses** se pueden exportar e importar por separado los intereses actuales y los de largo plazo. **Cantera** permite exportar e importar los juveniles en entrenamiento y el historial de promovidos. En **Transferencias**, la importación reemplaza el historial, pero no cambia jugadores ni presupuesto.

Desde **Ajustes → Asignar camiseta** puedes guardar una imagen por temporada. En **Vitrina → Dorsales históricos** se pueden elegir manualmente jugadores actuales o recuperados de temporadas, transferencias y salidas, o crear una ficha manual. Las fichas conservan el perfil y la imagen histórica, permiten completar datos y dorsal por temporada, y muestran partidos, goles, asistencias, porterías a cero y valoración media ponderada de las competiciones oficiales; amistosos y Copa Internacional Europea quedan fuera de esos totales. Cada temporada de la ficha puede retirarse y restaurarse; al retirarla, sus estadísticas salen de los totales sin borrar los datos originales. Retirar una ficha tampoco elimina el historial de la carrera.
