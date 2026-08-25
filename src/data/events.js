/* ---------------------------------------------------------------
 * Eventos: la voz del juego.
 *
 * Cada evento es una decisión con costo real. No hay opciones
 * gratis: la idea es que el jugador sienta el canje entre caja,
 * personas, reputación y futuro.
 *
 * `when(s)` decide si el evento es elegible; `weight` pondera la
 * elección dentro de los elegibles. Los efectos son datos, no
 * código, para que el motor siga siendo determinista y replicable.
 * --------------------------------------------------------------- */
(function (G) {
  'use strict';

  function humans(s) { return s.people.length; }
  function agentCount(s) { return s.agents.length; }
  function has(s, mod) { return s.modules.indexOf(mod) >= 0; }
  function routineShare(s) { return s.last ? s.last.humanRoutineShare : 0; }

  var EVENTS = [

    /* ---------- Acto I: sobrevivir ---------- */
    {
      id: 'ev-planillas', act: 1, weight: 10, once: true,
      when: function (s) { return !has(s, 'core-ledger') && s.turn >= 2; },
      speaker: 'Administración',
      title: 'La planilla maestra se rompió',
      text: 'Nadie sabe qué versión del archivo de facturación es la buena. Hay tres. ' +
            'Dos personas pasaron el día entero comparando celdas.',
      choices: [
        { label: 'Que lo arreglen a mano', hint: 'Gratis hoy, deuda para siempre.',
          fx: { deuda: 8, cultura: -3, log: 'Se arregló a mano. Nadie garantiza que no vuelva a pasar.' } },
        { label: 'Contratar un parche externo', hint: '-260 GOes y se calma un rato.',
          fx: { goes: -260, deuda: 3, log: 'Un consultor ordenó el archivo. El problema sigue siendo el archivo.' } },
        { label: 'Esto se resuelve con un sistema', hint: 'Descuento del 25% en Etendo Core este turno.',
          fx: { discount: { module: 'core-ledger', pct: 0.25 }, cultura: 1,
                log: 'Pediste una demo de Etendo Core. El equipo respiró.' } }
      ]
    },
    {
      id: 'ev-primer-agente', act: 1, weight: 9, once: true,
      when: function (s) { return agentCount(s) === 0 && s.turn >= 3; },
      speaker: 'Tu especialista',
      title: '"Me paso el 60% del día copiando datos"',
      text: 'Tu mejor especialista te muestra su semana. De cinco días, tres se le van en tareas ' +
            'que no requieren ni un gramo de criterio.',
      choices: [
        { label: 'Aguantá, es la etapa', hint: 'Ahorra plata. Cuesta moral.',
          fx: { cultura: -5, moral: -6, log: 'Aguantó. Anotó mentalmente que le dijiste que aguante.' } },
        { label: 'Contratar un junior para eso', hint: 'Resuelve hoy y agranda el problema mañana.',
          fx: { hire: 'junior', goes: -220, cultura: -1, log: 'Entró un junior a hacer la tarea que nadie quiere.' } },
        { label: 'Probemos un agente de intake', hint: '30% de descuento en el agente de datos.',
          fx: { discount: { agent: 'a-intake', pct: 0.30 }, cultura: 2,
                log: 'Se abrió la conversación sobre automatizar la carga de datos.' } }
      ]
    },
    {
      id: 'ev-cliente-impaciente', act: 1, weight: 8,
      when: function (s) { return s.backlogTotal > 14; },
      speaker: 'Cliente',
      title: 'Un cliente llama por tercera vez',
      text: 'Está esperando algo que vencía la semana pasada. No está enojado todavía: ' +
            'está decidiendo si enojarse.',
      choices: [
        { label: 'Todo el equipo a apagar el incendio', hint: 'Salva la cuenta, quema a la gente.',
          fx: { backlogClear: 10, cultura: -4, moral: -5, reputacion: 2, log: 'Se apagó el incendio a pulmón.' } },
        { label: 'Ser honesto y renegociar el plazo', hint: 'Cuesta algo de reputación, no cuesta gente.',
          fx: { reputacion: -4, cultura: 2, log: 'Llamaste y contaste la verdad. El cliente lo valoró a medias.' } },
        { label: 'Sumar un account que se ocupe del vínculo', hint: '-400 GOes.',
          fx: { goes: -400, hire: 'account', reputacion: 1, log: 'Ahora hay alguien cuyo trabajo es que esto no pase.' } }
      ]
    },
    {
      id: 'ev-renuncia-temprana', act: 1, weight: 7,
      when: function (s) { return s.cultura < 48 && humans(s) >= 3; },
      speaker: 'Recursos Humanos',
      title: 'Renuncia sobre la mesa',
      text: 'Alguien del equipo consiguió otra oferta. No es por plata: dice que acá no aprende nada nuevo.',
      choices: [
        { label: 'Igualar la oferta', hint: '-450 GOes y se queda por ahora.',
          fx: { goes: -450, cultura: -1, log: 'Se quedó por el sueldo. El motivo real sigue ahí.' } },
        { label: 'Dejarla ir', hint: 'Ahorra sueldo, cuesta cultura y capacidad.',
          fx: { quit: 1, cultura: -6, log: 'Se fue. El equipo tomó nota de por qué se fue.' } },
        { label: 'Ofrecerle un plan de crecimiento', hint: '-300 GOes, cultura y experiencia arriba.',
          fx: { goes: -300, cultura: 5, xpAll: 4, log: 'Se queda con un plan concreto de carrera. Otros preguntaron por el suyo.' } }
      ]
    },
    {
      id: 'ev-oportunidad-temprana', act: 1, weight: 6,
      when: function (s) { return s.turn >= 4; },
      speaker: 'Comercial',
      title: 'Aparece un pedido grande',
      text: 'Un cliente nuevo quiere el triple de volumen del que podés entregar. Paga bien y paga a tiempo.',
      choices: [
        { label: 'Aceptar todo', hint: 'Mucha demanda de golpe. Vas a sufrir.',
          fx: { demandSpike: 26, goes: 520, reputacion: -2, log: 'Entró el pedido completo. Ahora hay que hacerlo.' } },
        { label: 'Aceptar la mitad', hint: 'Equilibrado.',
          fx: { demandSpike: 12, goes: 260, log: 'Se tomó la mitad, con plazos que se pueden cumplir.' } },
        { label: 'Pasarlo a un colega y quedarte con comisión', hint: 'Caja sin carga.',
          fx: { goes: 180, reputacion: 1, log: 'Derivaste el pedido. Ganaste un aliado y una comisión.' } }
      ]
    },

    /* ---------- IA: gobierno, incidentes y confianza ---------- */
    {
      id: 'ev-agente-sin-freno', act: 2, weight: 10,
      when: function (s) { return agentCount(s) >= 2 && s.supervisionRatio > 1.25; },
      speaker: 'Incidente',
      title: 'Un agente ejecutó de más',
      text: 'Sin nadie mirando, un agente repitió una acción 140 veces. Nada catastrófico, ' +
            'pero el cliente lo vio antes que vos.',
      choices: [
        { label: 'Apagar el agente', hint: 'Seguridad inmediata, capacidad perdida.',
          fx: { removeAgent: 1, reputacion: -3, log: 'Se apagó el agente. También se apagó su capacidad.' } },
        { label: 'Poner reglas y auditoría', hint: '-300 GOes, confiabilidad arriba.',
          fx: { goes: -300, agentReliability: 0.10, reputacion: -2, dataQuality: 3,
                log: 'Se escribieron límites, permisos y trazas. Aburrido y necesario.' } },
        { label: 'Contratar un AI Ops', hint: '-700 GOes. El rol que gobierna la flota.',
          fx: { goes: -700, hire: 'agentops', cultura: 2, log: 'Entró un orquestador. Los agentes ahora tienen quien los mire.' } }
      ]
    },
    {
      id: 'ev-miedo-equipo', act: 2, weight: 9, once: true,
      when: function (s) { return agentCount(s) >= 2 && s.policies.transparency === 'opaque'; },
      speaker: 'Tu equipo',
      title: '"¿Nos están reemplazando?"',
      text: 'Aparecieron tres agentes en dos meses y nadie explicó nada. El equipo llegó a la ' +
            'conclusión más lógica y más equivocada.',
      choices: [
        { label: 'No decir nada, ya se van a acostumbrar', hint: 'La incertidumbre no se acostumbra.',
          fx: { cultura: -9, moral: -8, log: 'El silencio se interpretó como confirmación.' } },
        { label: 'Reunión abierta: qué hace cada agente y para qué', hint: 'Cambia la política a transparencia abierta.',
          fx: { setPolicy: { id: 'transparency', option: 'open' }, cultura: 6,
                log: 'Contaste el plan completo. Dos personas propusieron qué automatizar después.' } },
        { label: 'Comprometer que nadie se va por un agente', hint: 'Cultura muy arriba, te ata las manos.',
          fx: { cultura: 10, flag: 'noLayoffs', log: 'Te comprometiste públicamente. Ahora hay que sostenerlo.' } }
      ]
    },
    {
      id: 'ev-dato-sucio', act: 2, weight: 9,
      when: function (s) { return agentCount(s) >= 2 && s.dataQuality < 45; },
      speaker: 'Calidad',
      title: 'El agente automatizó el error',
      text: 'Los datos de base estaban mal y el agente los propagó a 300 registros en cuatro minutos. ' +
            'Hizo perfectamente lo que le pediste.',
      choices: [
        { label: 'Limpiar a mano lo que se pueda', hint: 'Ocupa capacidad, no resuelve la causa.',
          fx: { backlogAdd: 12, cultura: -2, log: 'Dos semanas limpiando registros. La causa sigue viva.' } },
        { label: 'Contratar un Data Steward', hint: '-480 GOes. Alguien responsable del dato.',
          fx: { goes: -480, hire: 'steward', dataQuality: 6, log: 'Ahora el dato tiene dueño.' } },
        { label: 'Ordenar el dato desde el ERP', hint: '-350 GOes, calidad de dato +12.',
          fx: { goes: -350, dataQuality: 12, log: 'Se normalizó el maestro de datos en el ERP. Los agentes lo agradecieron.' } }
      ]
    },
    {
      id: 'ev-salto-agentico', act: 2, weight: 12, once: true,
      when: function (s) { return has(s, 'core-ledger') && !has(s, 'agentic-bus') && agentCount(s) >= 2; },
      speaker: 'Tu AI Ops',
      title: 'Los agentes están atados de manos',
      text: 'Tus agentes analizan, redactan, proponen... y después un humano copia y pega el ' +
            'resultado en el sistema. Están trabajando al 45% de lo que pueden.',
      choices: [
        { label: 'Ya es bastante mejor que antes', hint: 'Conservador. Dejás valor arriba de la mesa.',
          fx: { cultura: -1, log: 'Se sigue copiando y pegando.' } },
        { label: 'Escribir integraciones a medida', hint: '-500 GOes, +0,12 de techo y deuda técnica.',
          fx: { goes: -500, ceilingBonus: 0.12, deuda: 10, log: 'Scripts propios: funciona hasta que se rompe.' } },
        { label: 'Activar el Agentic Bus de Etendo', hint: '25% de descuento en el módulo clave.',
          fx: { discount: { module: 'agentic-bus', pct: 0.25 }, cultura: 1,
                log: 'Pusiste el Agentic Bus en el plan del trimestre.' } }
      ]
    },
    {
      id: 'ev-todo-ia', act: 2, weight: 10,
      when: function (s) { return agentCount(s) >= 4 && humans(s) <= 4; },
      speaker: 'Un inversor',
      title: '"¿Y si achicás el equipo humano?"',
      text: 'Los números le cierran: los agentes hacen el volumen. Te propone reducir headcount ' +
            'a la mitad y triplicar el margen del trimestre.',
      choices: [
        { label: 'Hacerlo. Los números son los números', hint: 'Margen hoy, empresa vacía mañana.',
          fx: { quit: 2, goes: 700, cultura: -18, reputacion: -6, flag: 'gutted',
                log: 'Se fueron dos personas. El margen subió. El criterio se fue con ellas.' } },
        { label: 'Rechazar y explicar por qué', hint: 'Cultura arriba, sin caja extra.',
          fx: { cultura: 7, valorEstrategico: 3, log: 'Explicaste que el agente ejecuta y la persona decide. Le cerró a medias.' } },
        { label: 'Reconvertir en vez de reducir', hint: '-400 GOes: formación hacia roles estratégicos.',
          fx: { goes: -400, xpAll: 12, cultura: 6, valorEstrategico: 5,
                log: 'Nadie se fue: tres personas cambiaron de rol hacia arriba.' } }
      ]
    },
    {
      id: 'ev-agente-brilla', act: 2, weight: 6,
      when: function (s) { return agentCount(s) >= 3 && s.dataQuality >= 55; },
      speaker: 'Buenas noticias',
      title: 'El agente encontró algo que nadie vio',
      text: 'Cruzando datos que antes vivían en cinco lugares distintos, apareció un patrón: ' +
            'hay un segmento de clientes que paga más y se queja menos.',
      choices: [
        { label: 'Aprovecharlo ya', hint: 'Caja y reputación.',
          fx: { goes: 420, reputacion: 3, log: 'Se reorientó el esfuerzo comercial al segmento bueno.' } },
        { label: 'Convertirlo en propuesta de valor', hint: 'Valor estratégico +8.',
          fx: { valorEstrategico: 8, log: 'El hallazgo se volvió una propuesta empaquetable.' } }
      ]
    },

    /* ---------- Personas: crecimiento, clima y sentido ---------- */
    {
      id: 'ev-ascenso-natural', act: 2, weight: 8,
      when: function (s) { return routineShare(s) < 0.32 && humans(s) >= 3; },
      speaker: 'Tu Team Lead',
      title: 'Hay gente lista para el próximo escalón',
      text: 'Desde que la rutina la hacen los agentes, dos personas empezaron a traer propuestas ' +
            'en vez de tareas. Están listas y lo saben.',
      choices: [
        { label: 'Todavía no, hay mucho por hacer', hint: 'Ahorra plata, frustra gente.',
          fx: { cultura: -6, moral: -4, log: 'Se postergó. Uno actualizó su perfil esa misma noche.' } },
        { label: 'Promover a una', hint: '-320 GOes.',
          fx: { goes: -320, promote: 1, cultura: 3, log: 'Una promoción concreta vale más que diez discursos.' } },
        { label: 'Promover a las dos', hint: '-620 GOes, cultura y estrategia arriba.',
          fx: { goes: -620, promote: 2, cultura: 7, valorEstrategico: 4,
                log: 'Dos personas subieron de rol. El resto entendió el mensaje.' } }
      ]
    },
    {
      id: 'ev-burnout', act: 2, weight: 9,
      when: function (s) { return s.last && s.last.utilization > 0.92; },
      speaker: 'Salud del equipo',
      title: 'El equipo está al límite',
      text: 'Tres personas trabajaron los últimos dos fines de semana. Nadie se queja en voz alta, ' +
            'que es exactamente la peor señal.',
      choices: [
        { label: 'Un empujón más, ya casi', hint: 'Capacidad ahora, renuncias después.',
          fx: { cultura: -10, moral: -12, flag: 'pushedHard', log: 'Se apretó una vez más. La cuenta llega igual.' } },
        { label: 'Frenar y redistribuir', hint: 'Pierde algo de capacidad este turno.',
          fx: { backlogAdd: 8, cultura: 6, moral: 8, log: 'Se corrió trabajo y se bajó la carga.' } },
        { label: 'Automatizar lo que los tiene tapados', hint: '-380 GOes: agente de rutina con descuento.',
          fx: { goes: -380, addAgent: 'a-intake', cultura: 4,
                log: 'Se automatizó la carga que los estaba enterrando.' } }
      ]
    },
    {
      id: 'ev-cultura-alta', act: 3, weight: 7,
      when: function (s) { return s.cultura >= 72; },
      speaker: 'Mercado laboral',
      title: 'Te llegan currículums sin buscarlos',
      text: 'Se corrió la voz de que acá se aprende y no se quema a la gente. Tenés una fila de ' +
            'candidatos buenos y ninguna búsqueda abierta.',
      choices: [
        { label: 'Contratar un senior a mitad de costo', hint: '-310 GOes.',
          fx: { goes: -310, hire: 'senior', log: 'Entró un senior que en otro contexto no te hubiera contestado.' } },
        { label: 'Capitalizarlo como marca empleadora', hint: 'Reputación y valor estratégico.',
          fx: { reputacion: 5, valorEstrategico: 6, log: 'La cultura se volvió argumento comercial.' } }
      ]
    },
    {
      id: 'ev-conflicto-ia', act: 2, weight: 7,
      when: function (s) { return agentCount(s) >= 3 && s.cultura < 50; },
      speaker: 'Conflicto interno',
      title: 'Dos personas se niegan a usar los agentes',
      text: 'No es capricho: sienten que están entrenando a lo que las va a reemplazar. ' +
            'Y hasta ahora nadie les dio un motivo para pensar distinto.',
      choices: [
        { label: 'Es obligatorio y punto', hint: 'Adopción forzada, cultura al piso.',
          fx: { cultura: -11, moral: -8, log: 'Se impuso. Se usa mal, a desgano y con errores.' } },
        { label: 'Sentarse a escuchar y rediseñar el rol', hint: '-260 GOes, tiempo bien invertido.',
          fx: { goes: -260, cultura: 8, xpAll: 5, adoption: 0.08,
                log: 'Se rediseñaron los dos roles. Ahora supervisan lo que antes hacían a mano.' } },
        { label: 'Dejarlas afuera del cambio', hint: 'Evita el conflicto y congela a dos personas.',
          fx: { cultura: -4, log: 'Quedaron al margen. También quedaron al margen de su propio futuro.' } }
      ]
    },
    {
      id: 'ev-sentido', act: 3, weight: 6,
      when: function (s) { return s.valorEstrategico >= 40 && s.cultura >= 55; },
      speaker: 'Tu estratega',
      title: '"Ahora sí estamos haciendo lo importante"',
      text: 'Tu estratega te muestra el trimestre: el equipo pasó de correr detrás de la operación ' +
            'a diseñar cómo la empresa gana.',
      choices: [
        { label: 'Documentarlo y volverlo método', hint: 'Valor estratégico +10.',
          fx: { valorEstrategico: 10, dataQuality: 3, log: 'El criterio se volvió método replicable.' } },
        { label: 'Compartir la ganancia con el equipo', hint: '-500 GOes, cultura +12.',
          fx: { goes: -500, cultura: 12, log: 'Se repartió parte del resultado. Nadie se olvida de un turno así.' } }
      ]
    },

    /* ---------- Mercado y reputación ---------- */
    {
      id: 'ev-competidor-ia', act: 2, weight: 8,
      when: function (s) { return s.turn >= 9; },
      speaker: 'Mercado',
      title: 'Un competidor bajó los precios un 30%',
      text: 'Automatizó su back office y ahora cotiza por debajo de tu costo. Tus clientes se ' +
            'enteraron el mismo día que vos.',
      choices: [
        { label: 'Igualar el precio', hint: 'Retenés clientes, sufre el margen.',
          fx: { marginHit: 0.14, reputacion: 1, log: 'Se igualó el precio. El margen se comió el ajuste.' } },
        { label: 'Competir por valor, no por precio', hint: 'Requiere tener valor real que mostrar.',
          fx: { valorEstrategico: 6, reputacion: -2, demandMul: -0.06,
                log: 'Se sostuvo el precio y se explicó el valor. Perdiste dos cuentas chicas.' } },
        { label: 'Bajar tu propio costo automatizando', hint: '-420 GOes, costos -8% permanente.',
          fx: { goes: -420, costCut: 0.08, log: 'Se atacó el costo desde el proceso, no desde el precio.' } }
      ]
    },
    {
      id: 'ev-auditoria', act: 2, weight: 7,
      when: function (s) { return s.turn >= 8 && s.dataQuality < 55; },
      speaker: 'Auditoría',
      title: 'Auditoría de un cliente grande',
      text: 'Quieren ver trazabilidad de los últimos seis meses. Tenés la información: ' +
            'repartida en correos, planillas y la memoria de tres personas.',
      choices: [
        { label: 'Armarlo a pulmón esta semana', hint: 'Consume capacidad, sale raspando.',
          fx: { backlogAdd: 14, cultura: -5, reputacion: -1, log: 'Se armó a pulmón. Pasó, pero fue una semana perdida.' } },
        { label: 'Pedir prórroga y ordenar el dato', hint: '-380 GOes, calidad de dato +14.',
          fx: { goes: -380, dataQuality: 14, reputacion: -3, log: 'Se pidió tiempo y se ordenó el dato de verdad.' } }
      ]
    },
    {
      id: 'ev-cliente-estrella', act: 3, weight: 8,
      when: function (s) { return s.reputacion >= 62; },
      speaker: 'Cliente corporativo',
      title: 'Te quieren como socio, no como proveedor',
      text: 'Un cliente grande te propone entrar en su comité de estrategia. Pide dedicación real ' +
            'de tu gente más senior.',
      choices: [
        { label: 'Aceptar', hint: 'Estrategia y reputación arriba, capacidad comprometida.',
          fx: { valorEstrategico: 12, reputacion: 6, backlogAdd: 6,
                log: 'Entraste al comité. Cambió la conversación con todo el mercado.' } },
        { label: 'Declinar, no da la capacidad', hint: 'Prudente. Y una puerta que se cierra.',
          fx: { reputacion: -2, log: 'Se declinó. Entendieron, pero llamaron a otro.' } }
      ]
    },
    {
      id: 'ev-mala-entrega', act: 2, weight: 8,
      when: function (s) { return s.last && s.last.slaMissed > 2; },
      speaker: 'Reclamo',
      title: 'Entregaste algo con errores',
      text: 'Salió con el nombre del cliente mal escrito. Tres veces. En la pieza principal.',
      choices: [
        { label: 'Rehacerlo gratis y disculparse', hint: '-220 GOes, salva el vínculo.',
          fx: { goes: -220, reputacion: 1, log: 'Se rehizo sin cobrar. El cliente valoró la respuesta.' } },
        { label: 'Poner control de calidad en el proceso', hint: '-380 GOes: agente de QA.',
          fx: { goes: -380, addAgent: 'a-qa', reputacion: 2, log: 'Ahora todo pasa por revisión antes de salir.' } },
        { label: 'Fue un caso aislado', hint: 'Gratis. Y va a volver a pasar.',
          fx: { reputacion: -5, log: 'No se cambió nada. Se anotó como caso aislado el tercero del mes.' } }
      ]
    },
    {
      id: 'ev-inversion', act: 3, weight: 7,
      when: function (s) { return s.turn >= 14 && s.reputacion >= 55; },
      speaker: 'Inversor',
      title: 'Ofrecen capital para acelerar',
      text: '1.800 GOes ahora, a cambio de meter presión sobre el crecimiento trimestral.',
      choices: [
        { label: 'Tomarlo', hint: '+1.800 GOes y presión de demanda.',
          fx: { goes: 1800, demandSpike: 18, cultura: -3, log: 'Entró capital. También entró la presión.' } },
        { label: 'Crecer con lo propio', hint: 'Cultura y estrategia arriba, sin caja.',
          fx: { cultura: 4, valorEstrategico: 5, log: 'Se decidió crecer con caja propia y a otro ritmo.' } }
      ]
    },
    {
      id: 'ev-deuda-tecnica', act: 3, weight: 7,
      when: function (s) { return s.deuda >= 22; },
      speaker: 'Operaciones',
      title: 'La deuda operativa te está comiendo',
      text: 'Cada mes se pierde tiempo en parches, integraciones caseras y excepciones que ' +
            'nadie recuerda por qué existen.',
      choices: [
        { label: 'Seguir parcheando', hint: 'La deuda crece sola.',
          fx: { deuda: 8, cultura: -3, log: 'Otro parche encima del parche.' } },
        { label: 'Frenar un mes y ordenar', hint: '-500 GOes, deuda -70%.',
          fx: { goes: -500, deudaMul: 0.3, cultura: 3, log: 'Se dedicó un mes a ordenar. Dolió y valió la pena.' } },
        { label: 'Unificar todo en el ERP', hint: '-620 GOes, deuda -85% y calidad de dato +8.',
          fx: { goes: -620, deudaMul: 0.15, dataQuality: 8,
                log: 'Se migraron los parches al ERP. Un solo lugar donde mirar.' } }
      ]
    },

    /* ---------- Cierre de actos ---------- */
    {
      id: 'ev-espejo-1', act: 1, weight: 5, once: true,
      when: function (s) { return s.turn >= 7; },
      speaker: 'Vos, a las 2 de la mañana',
      title: '¿Qué empresa estás construyendo?',
      text: 'Sobreviviste el primer semestre. La pregunta ya no es si aguantás: es hacia dónde vas.',
      choices: [
        { label: 'Una máquina de eficiencia', hint: 'Foco en costo y automatización.',
          fx: { flag: 'pathEfficiency', costCut: 0.05, cultura: -1, log: 'Elegiste eficiencia como bandera.' } },
        { label: 'Un lugar donde la gente crece', hint: 'Foco en personas.',
          fx: { flag: 'pathPeople', cultura: 6, xpAll: 6, log: 'Elegiste que la empresa haga crecer a su gente.' } },
        { label: 'Un equipo que decide mejor que nadie', hint: 'Foco en criterio y estrategia.',
          fx: { flag: 'pathStrategy', valorEstrategico: 7, log: 'Elegiste competir por criterio.' } }
      ]
    },
    {
      id: 'ev-espejo-2', act: 3, weight: 5, once: true,
      when: function (s) { return s.turn >= 18; },
      speaker: 'Tu equipo, en una reunión',
      title: 'Alguien pregunta qué sigue',
      text: 'La operación anda. Los agentes ejecutan. Las personas ya no apagan incendios. ' +
            'Y entonces aparece la pregunta más difícil: ¿ahora qué?',
      choices: [
        { label: 'Crecer más rápido', hint: 'Demanda y caja.',
          fx: { demandMul: 0.10, goes: 300, log: 'Se apretó el acelerador comercial.' } },
        { label: 'Construir algo propio', hint: 'Valor estratégico +12.',
          fx: { valorEstrategico: 12, log: 'Se abrió una línea de producto propia.' } },
        { label: 'Hacer de esto un lugar irrepetible', hint: 'Cultura +12, reputación +4.',
          fx: { cultura: 12, reputacion: 4, log: 'Se invirtió en que nadie quiera irse de acá.' } }
      ]
    },

    /* ---------- Comodines ---------- */
    {
      id: 'ev-estacional', act: 2, weight: 6,
      when: function (s) { return s.sector.seasonal && (s.turn % 12 === 3 || s.turn % 12 === 9); },
      speaker: 'Calendario',
      title: 'Arranca la campaña',
      text: 'Toda la demanda del semestre entra en ocho semanas. Como cada año, ' +
            'y como cada año no estás del todo listo.',
      choices: [
        { label: 'Sumar temporarios', hint: '-360 GOes, capacidad ya.',
          fx: { goes: -360, hire: 'junior', demandSpike: 22, log: 'Entraron refuerzos temporales.' } },
        { label: 'Confiar en la operación automatizada', hint: 'Depende de tus agentes y tu dato.',
          fx: { demandSpike: 22, agentStress: true, log: 'Se afrontó la campaña con la operación puesta.' } }
      ]
    },
    {
      id: 'ev-buena-racha', act: 2, weight: 5,
      when: function (s) { return s.reputacion >= 58 && s.last && s.last.slaMissed === 0; },
      speaker: 'Buenas noticias',
      title: 'Un cliente te recomendó sin que le pidas',
      text: 'Cumpliste todo, a tiempo y bien. Alguien lo contó en una mesa donde había dos clientes potenciales.',
      choices: [
        { label: 'Aprovechar la ola', hint: 'Demanda y reputación.',
          fx: { demandSpike: 10, reputacion: 3, log: 'Entraron dos consultas por recomendación.' } },
        { label: 'Pedir un testimonio y sistematizarlo', hint: 'Demanda permanente +8%.',
          fx: { demandMul: 0.08, valorEstrategico: 3, log: 'Se convirtió la recomendación en canal.' } }
      ]
    },
    {
      id: 'ev-caja-corta', act: 1, weight: 9,
      when: function (s) { return s.goes < 700; },
      speaker: 'Finanzas',
      title: 'La caja no llega a fin de mes',
      text: 'Faltan tres semanas para cobrar y dos para pagar sueldos. Ya conocés la sensación.',
      choices: [
        { label: 'Adelantar cobranza con descuento', hint: '+520 GOes, resigna margen.',
          fx: { goes: 520, marginHit: 0.06, log: 'Se adelantó cobranza resignando parte del importe.' } },
        { label: 'Automatizar la cobranza', hint: '-340 GOes hoy, cobranza sana siempre.',
          fx: { goes: -340, addAgent: 'a-billing', log: 'Un agente ahora persigue cada factura sin olvidarse.' } },
        { label: 'Postergar tu propio sueldo', hint: '+380 GOes, cultura +2.',
          fx: { goes: 380, cultura: 2, log: 'El CEO se postergó a sí mismo. El equipo lo supo.' } }
      ]
    }
  ];

  G.EVENTS = EVENTS;
})(globalThis.GOES || (globalThis.GOES = {}));
