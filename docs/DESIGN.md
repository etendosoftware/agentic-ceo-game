# AGENTIC CEO — documento de diseño

Este documento explica **por qué** el juego está modelado así. El objetivo no es simular una
empresa con precisión contable: es construir un sistema donde la única forma de ganar sea la
que queremos enseñar, y donde los atajos tentadores (automatizar y achicar, o resistirse a
automatizar) se sientan mal por sus propias consecuencias, no por un cartel que lo diga.

---

## 1. La abstracción central: cuatro naturalezas del trabajo

Toda la demanda de cualquier rubro se descompone en cuatro clases. No son departamentos: son
tipos de trabajo, y cada recurso rinde distinto en cada uno.

| Clase | Qué es | Quién la hace bien |
|-------|--------|--------------------|
| **Rutina** | carga de datos, facturación, seguimiento, reportes | agentes de IA, con ERP detrás |
| **Ejecución** | la producción del servicio: campañas, código, escritos, logística | humano + copiloto |
| **Relación** | clientes, confianza, negociación | personas, casi exclusivamente |
| **Estrategia** | decidir a qué juega la empresa | personas con tiempo y contexto |

Esta descomposición es la que hace posible todo lo demás. Sin ella, "sumar IA" sería un
multiplicador plano y el juego no tendría nada que enseñar.

La mezcla la define el rubro. Una agencia de marketing es 40% rutina; un bufete, 38% con más
relación; una distribuidora de agroquímicos, 48%.

---

## 2. El modelo de capacidad

Cada persona y cada agente tienen **1,0 de tiempo por turno** (un turno = un mes) y un vector
de eficacia: cuántas unidades de trabajo producirían si dedicaran todo su tiempo a esa clase.

### 2.1 Eficacia humana

```
eff[c] = base[rol][c]
       × (0,72 + 0,0056 × ánimo)        ánimo 50 → 1,00 ; ánimo 100 → 1,28
       × (1 − deuda/260)                tope −26%
       × (1 + copiloto Etendo[c])
       × (1 + régimen de trabajo)
       × (1 + boost de Team Leads)
       × (1 + boost de estrategia)      solo para la clase estrategia
```

### 2.2 Eficacia de un agente

```
eff[c] = base[agente][c]
       × techo                          ← acá vive la lección sobre el ERP
       × factorDato                     1 − sensibilidad × (1 − dato/100) × 0,78
       × confiabilidad                  se degrada sin supervisión
       × (1 + adopción)                 transparencia + alfabetización en IA
       × (1 + boost de flota)           agente orquestador
       × (1 + boost de AI Ops)
       × penalizaciónGobierno           1 / √(1 + brecha)
```

El **techo** arranca en **0,45** y sube con los módulos:

| | techo |
|---|---|
| sin ERP | 45% |
| + Etendo Core | 60% |
| + Agentic Bus | 100% |
| + Motor de decisión | 110% |
| + agente orquestador | 118% |

Traducido a números concretos, un agente de intake (14 de eficacia base en rutina) produce:

| Contexto | Unidades por mes | GOes por unidad |
|----------|-----------------|-----------------|
| sin ERP, dato en 25 | 2,6 | 35 |
| con Core, dato en 39 | 4,2 | 21 |
| con Bus, dato en 70 | 10,0 | 9 |

Un analista junior produce 9 unidades de rutina por 190 de sueldo: **21 GOes por unidad**. O
sea: el agente sin ERP es *peor negocio que contratar un junior*, empata con Core y recién con
el Agentic Bus es 2,3 veces mejor. Esa progresión es el argumento del juego expresado en la
economía, no en un texto.

### 2.3 El asignador: dos pasadas, y el orden importa

```
pasada 1: AGENTES   → eligen por CAPACIDAD (van a lo que mejor saben hacer)
pasada 2: PERSONAS  → eligen por VALOR DE NEGOCIO (con el peso de la política del CEO)
```

Esta decisión de diseño es la más importante del motor. La primera versión usaba una sola pasada
con "el mejor trabajador primero", y producía un resultado correcto pero pedagógicamente
desastroso: como un especialista humano tiene más eficacia en rutina que un agente sin ERP, las
personas se quedaban con la rutina y los agentes recién comprados no hacían nada.

Poner a una persona a hacer rutina porque "rinde un poco más que el agente" es exactamente el
error que el juego quiere mostrar. Con el orden agentes → personas, la flota absorbe lo que
puede y el tiempo humano se reasigna solo hacia arriba. Medido: la rutina en manos humanas pasó
del 39% al 7% en las partidas de la estrategia híbrida.

El contraste entre criterios también le da sentido a la política de prioridad: si el CEO
prioriza plazos, su gente tapa los huecos de rutina que el agente no alcanzó; si protege la
estrategia, ese hueco queda descubierto y el tiempo humano va a pensar.

### 2.4 Holgura

El tiempo humano que sobra después de atender la demanda **no se desperdicia**: se va a
estrategia, rindiendo al 70%. La holgura es de donde sale pensar. Es también la razón por la
que el valor estratégico es casi inalcanzable mientras haya atraso: primero hay que ponerse al
día con la operación.

### 2.5 Supervisión y gobierno

```
necesidad = Σ supervisión[agente] × 0,5 × (1 − alivio Etendo) × (1 + extra por política)
capacidad = Σ capacidad de supervisión de las personas   (AI Ops: 3,4 ; senior: 0,9 ; junior: 0,25)
brecha    = max(0, necesidad / capacidad − 1)
```

La brecha hace tres cosas: penaliza la eficacia de los agentes, acelera su deriva
(`confiabilidad −= 0,006 + brecha × 0,055` por mes) y dispara incidentes. Un incidente cuesta
2,5 de reputación, 140 GOes y 2,2 puntos de penalización en el puntaje final.

Además, la supervisión **consume tiempo humano real** (12% de la necesidad cubierta), repartido
proporcionalmente a la capacidad de supervisión de cada persona.

---

## 3. La experiencia: el mecanismo que conecta automatización con carrera

```
xp ganada = Σ tiempo[c] × valorFormativo[c] × (1 + boosts) × 3,4

valorFormativo = { rutina 0,22 ; ejecución 1,00 ; relación 1,05 ; estrategia 1,70 }
```

La rutina casi no enseña. Por eso automatizarla no solo libera horas: **acelera el crecimiento
profesional de las personas**, que es el requisito para promoverlas. Y el rol de *Estratega* no
se puede contratar: solo se llega promoviendo a un senior. Si nunca sacaste la rutina de encima,
nadie llega a tener la experiencia necesaria.

---

## 4. Las métricas blandas

### Reputación (0–100)
```
Δ = (calidad − 0,74) × 7
  + (ritmo − 0,78) × 9              ritmo = entregado / demanda del mes
  − perdido × 0,07
  − presiónAtraso × 1,5             atraso / demanda mensual, tope 3
  + (72 − reputación) × 0,028       el mercado sube la vara
```
Acotado a [−7, +6] por mes. La reversión hacia 72 es deliberada: sostener 100 exige seguir
entregando bien todos los meses.

### Cultura (0–100)
```
Δ = política de jornada + reparto de valor + transparencia + gobierno de IA
  + roles de cultura y liderazgo + módulos (HR, copiloto)
  − burnout                        max(0, carga − 0,92) × 15 × (1 − escudos)
  − penalización por rutina        max(0, rutinaHumana − 0,40) × 7
  + alegría de crecer              xp promedio × 0,18, tope 3
  − 3,2 por cada renuncia
  + reversión a 52                 0,035 / 0,055 / 0,10 según qué tan alta esté
```

La transparencia sobre la IA solo pesa si hay agentes desplegados: no tiene sentido penalizar
por "no explicar la IA" a una empresa que no tiene ninguna.

### Calidad del dato (0–100)
Sube con Data Stewards y módulos. **Baja sola si no tenés Etendo Core** y el equipo crece:
`−0,7 − 0,13 × (personas + agentes)`. Crecer sin sistema degrada el dato, y el dato degradado
degrada a todos los agentes. Es el bucle que hace que "primero el ERP" sea la jugada correcta.

### Valor estratégico (0–100)
```
Δ = estrategia entregada × 0,55 × (1 + asistencia de research)
  + módulos (motor de decisión: +2,6)
  − (0,5 + VE × 0,035)              decaimiento proporcional
```
El decaimiento proporcional crea un techo natural: mantener 90 exige producir ~3,7 por mes de
forma sostenida. El VE abre los contratos premium y las líneas de producto propias, que son la
única forma de facturar sin consumir capacidad del equipo.

### Deuda operativa (0–100)
Crece si no hay Core y el equipo pasa de 4 integrantes, y con la brecha de gobierno. Se come
capacidad humana (hasta −26%) y suma costo fijo.

---

## 5. Economía

```
facturación = (rutina + ejecución + relación) entregadas
            × valor por unidad del rubro
            × multiplicador promedio de contratos
            × (0,82 + 0,18 × calidad)
            × (1 + margen) × (1 + agente de cobranzas)
            + ingreso de líneas propias

costos = (sueldos + agentes + licencias Etendo + gastos generales) × (1 − recorte)
gastos generales = 70 + 10 × personas + 5 × agentes + 2 × deuda
```

La estrategia entregada **no factura**: paga en valor estratégico. Es la tensión de fondo de la
partida: lo que te da puntaje no es lo que te da caja este mes.

### Calibración

| Rubro | GOes/unidad | Caja inicial | Demanda base |
|-------|------------|--------------|--------------|
| Marketing | 52 | 2.600 | 40 |
| Software | 56 | 3.000 | 36 |
| Legal | 60 | 3.400 | 32 |
| Agro | 54 | 4.900 | 44 |

El estado inicial es deliberadamente **capacidad-limitado**: la demanda supera lo que el equipo
puede entregar en un 50%. Ese hueco es dinero sobre la mesa, y es el motor de toda la partida.
El atraso no mata rápido (se cae el 35% de lo vencido por mes), así que acumular cola es una
pérdida de oportunidad más que una muerte súbita.

### El atraso

Dos baldes por clase: `fresco` y `vencido`. Lo fresco que no se hizo pasa a vencido; de lo
vencido que sigue sin hacerse se pierde el 35% (clientes que se van). El equilibrio natural
queda alrededor de 3 veces el hueco mensual.

---

## 6. El foco: el recurso verdaderamente escaso

2 acciones por mes. 48 en toda la partida, para 8 módulos, 8 tipos de agente, 10 roles, 6
programas de cultura, 5 políticas, contratos y productos. No alcanza, y eso es el punto.

Y se recupera **delegando**: un Team Lead devuelve una acción por mes, un Estratega otra, hasta
un máximo de 4. Es la traducción mecánica de "no podés escalar una empresa si todas las
decisiones pasan por vos", y le da un segundo motivo para promover gente además de la capacidad.

---

## 7. El puntaje: Índice Agéntico

```
base = 0,20 × patrimonio + 0,17 × reputación + 0,20 × cultura
     + 0,22 × valor estratégico + 0,21 × eficiencia

multiplicador = 1 + 0,15 × hibridez + 0,15 × elevación
penalización  = incidentes × 2,2 + renuncias × 2,6 + deuda promedio × 0,16

total = (base × multiplicador − penalización) × 8,8
```

- **patrimonio** = caja + ingreso de productos × 10 + contratos × 90 + VE × 28 + reputación × 12,
  normalizado sobre 340
- **eficiencia** = unidades entregadas por integrante (personas + agentes × 0,6), normalizado sobre 13
- **hibridez** = campana centrada en 1 agente por persona, ancho 0,85. Vale 0 si no hay al menos
  2 personas y 1 agente
- **elevación** = proporción de personas en roles estratégicos o de vínculo

Cultura y valor estratégico juntos pesan **42%**, más del doble que el patrimonio. Y los dos
multiplicadores premian exactamente las dos cosas que el juego quiere enseñar: equipos mixtos y
personas que subieron de rol.

### Rangos

| Rango | Desde | Nombre |
|-------|-------|--------|
| S+ | 960 | Empresa Agéntica |
| S | 830 | Referente del rubro |
| A | 690 | Empresa sólida |
| B | 520 | En transición |
| C | 350 | Sobreviviente |
| D | 0 | Apagando incendios |

Calibrado contra 160 partidas de bots: la estrategia híbrida bien ejecutada aterriza en S. Para
S+ hace falta además no tener incidentes de IA, no perder gente y sacar productividad real por
integrante.

Terminar la partida por quiebra, colapso de reputación o colapso de cultura multiplica el
puntaje por 0,45.

---

## 8. Los caminos que pierden, y por qué

Las cifras son promedios sobre 40 seeds en el rubro marketing.

**Solo humanos** (145 puntos, 8% sobrevive). Contratar es la respuesta intuitiva y es carísima:
cada persona suma sueldo fijo y gastos generales, y termina haciendo rutina, así que no gana
experiencia y no puede ascender. La cultura se hunde por sobrecarga y por el porcentaje de
tiempo en tareas repetitivas. El equipo llega a 12 personas y la caja no aguanta.

**Solo IA** (63 puntos, 0% sobrevive). Los agentes cubren la rutina pero el techo del 45% los
deja en modo sugerencia, la calidad del dato se degrada porque no hay Core, y con pocas personas
no hay supervisión: deriva, incidentes, reputación al piso. Muere por reputación alrededor del
mes 6.

**IA sin gobierno** (65 puntos, 0% sobrevive). Igual que la anterior pero con la política "que
corra sola": más capacidad, cero control. Es la que muere más rápido y más fea.

**No hacer nada** (240 puntos, 45% sobrevive). La empresa base es levemente rentable, así que se
puede terminar la partida sin hacer nada. Se termina con rango D: sobreviviste y no construiste
nada.

**Híbrida con Etendo** (890 puntos, 95% sobrevive). Core primero, después el Agentic Bus, agentes
para la rutina, promociones cuando la gente ya tiene experiencia, un AI Ops cuando la flota lo
pide, transparencia abierta, programas de cultura, y líneas propias cuando hay valor estratégico.

---

## 9. Presentación

- Canvas de **384×216 lógicos**, escalado por factores enteros. Sin interpolación.
- Cero assets: todo procedural. Suelo isométrico de baldosas 32×16, personas de 7×13 píxeles con
  color de camisa por rol e insignia por nivel, agentes como núcleos flotantes con su color,
  rack de Etendo con una luz por módulo.
- **La escena no es decorativa.** Los paquetes que cruzan la pantalla son el trabajo del mes
  pasado, con el color de su naturaleza, saliendo de quien realmente lo hizo. Los haces que
  bajan del rack a los agentes están punteados sin el Agentic Bus y sólidos con él: ahí se ve,
  sin leer un número, que la IA pasó de sugerir a ejecutar.
- Tipografía de mapa de bits 5×7 dibujada a mano, 80 glifos con mayúsculas acentuadas y ocho
  iconos. Un atlas cacheado por color.
- La UI de gestión es DOM con Silkscreen, siempre en múltiplos de 8px. Un juego de gestión
  necesita densidad de texto legible: pelearla en canvas sería peor para el jugador.

Dos vistas alternables: la **Oficina** se mira, el **War room** se lee. El war room incluye un
pronóstico honesto del mes siguiente, que corre el asignador real sobre una copia del estado.
Mostrar "capacidad por clase" sería mentir: el tiempo de una persona no se puede gastar dos veces.

---

## 10. Determinismo, replay y lo que viene

Toda la aleatoriedad pasa por un mulberry32 sembrado, cuyo estado se serializa dentro de la
partida. El estado completo es JSON puro. La misma seed más la misma secuencia de decisiones da
exactamente el mismo resultado, verificado de punta a punta por `tools/verify-replay.mjs`.

Sobre eso se apoya la hoja de ruta:

1. **Ranking online.** El replay (seed + acciones + elecciones de evento) ya se exporta y se
   valida con `G.Multiplayer.verify`. Falta el backend. El servidor recalcula el puntaje: no le
   cree al cliente.

2. **Multijugador por roles.** Cada acción declara su rol. Con `canPerform` filtrando la UI,
   cinco jugadores (CEO, COO, CTO, CFO, CHRO) comparten una empresa con tableros distintos y
   el foco pasa a ser un presupuesto compartido del comité. El interés del diseño está en que
   los roles tienen incentivos parcialmente contrapuestos: el CTO quiere desplegar flota, el
   CHRO cuida el clima, el CFO mira la caja. Es la misma tensión que el juego de un jugador
   resuelve solo, pero repartida entre personas.

3. **Compra y venta de servicios.** `snapshotForTrade` ya expone capacidad libre por naturaleza
   de trabajo, techo de la flota y un precio de referencia por unidad. Una empresa con holgura
   en ejecución le puede vender capacidad a otra tapada de trabajo, y una con valor estratégico
   alto puede vender criterio. Ese mercado convierte las cuatro naturalezas del trabajo en una
   economía entre jugadores.
