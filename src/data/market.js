/* ---------------------------------------------------------------
 * Mercado: contratos y productos propios.
 *
 * Los contratos traen demanda (y plata). Los productos propios
 * traen plata SIN traer demanda: son la recompensa del valor
 * estratégico acumulado, la única forma de romper el techo de
 * "facturo lo que mi gente alcanza a hacer".
 * --------------------------------------------------------------- */
(function (G) {
  'use strict';

  var CONTRACT_TYPES = [
    {
      id: 'retainer-small', name: 'Cuenta chica', tier: 1,
      demand: 6, valueMul: 1.0, duration: 8,
      req: {}, risk: 0.05,
      desc: 'Poco volumen, poco riesgo. Paga las cuentas.'
    },
    {
      id: 'retainer-mid', name: 'Cuenta mediana', tier: 2,
      demand: 11, valueMul: 1.12, duration: 10,
      req: { reputacion: 44 }, risk: 0.08,
      desc: 'El pan de todos los meses cuando ya tenés nombre.'
    },
    {
      id: 'project-rush', name: 'Proyecto urgente', tier: 2,
      demand: 15, valueMul: 1.4, duration: 4,
      req: { reputacion: 38 }, risk: 0.22, slaStrict: true,
      desc: 'Paga muy bien y vence ya. Si no llegás, te cuesta reputación.'
    },
    {
      id: 'public-tender', name: 'Licitación', tier: 2,
      demand: 22, valueMul: 1.06, duration: 10,
      req: { reputacion: 52, dataQuality: 55 }, risk: 0.12, auditRisk: 0.2,
      desc: 'Volumen enorme y auditoría encima. Sin dato prolijo, es una trampa.'
    },
    {
      id: 'enterprise', name: 'Cuenta corporativa', tier: 3,
      demand: 18, valueMul: 1.32, duration: 12,
      req: { reputacion: 60, valorEstrategico: 24 }, risk: 0.1,
      desc: 'Exige madurez operativa. Cuando la tenés, cambia la escala.'
    },
    {
      id: 'strategic-partner', name: 'Socio estratégico', tier: 4,
      demand: 12, valueMul: 1.85, duration: 12,
      req: { reputacion: 68, valorEstrategico: 44, cultura: 58 }, risk: 0.06, premium: true,
      desc: 'No te compran horas: te compran criterio. El mejor negocio del tablero.'
    }
  ];

  /* Productos propios: se lanzan con valor estratégico, no con caja. */
  var PRODUCTS = [
    {
      id: 'packaged', name: 'Servicio empaquetado', cost: 620,
      req: { valorEstrategico: 28 }, income: 190, reputacion: 3,
      names: {
        marketing: 'Método de marca en 6 semanas',
        software: 'Módulo vertical licenciable',
        legal: 'Programa de compliance llave en mano',
        agro: 'Plan de campaña con financiación'
      },
      desc: 'Dejás de vender horas y empezás a vender un resultado repetible.'
    },
    {
      id: 'platform', name: 'Plataforma propia', cost: 1250,
      req: { valorEstrategico: 52, dataQuality: 60 }, income: 420, reputacion: 5,
      names: {
        marketing: 'Plataforma de performance para clientes',
        software: 'Producto SaaS propio',
        legal: 'Portal de expedientes para clientes',
        agro: 'Portal de pedidos y trazabilidad'
      },
      desc: 'Ingreso recurrente que no consume capacidad del equipo.'
    },
    {
      id: 'network', name: 'Red de partners', cost: 1800,
      req: { valorEstrategico: 74, cultura: 62, reputacion: 66 }, income: 700, reputacion: 8,
      names: {
        marketing: 'Red de agencias asociadas',
        software: 'Ecosistema de integradores',
        legal: 'Red de corresponsalías',
        agro: 'Red de distribuidores satélite'
      },
      desc: 'Otros venden y operan tu método. Escala sin headcount.'
    }
  ];

  G.CONTRACT_TYPES = CONTRACT_TYPES;
  G.CONTRACT_TYPES_BY_ID = G.U.by(CONTRACT_TYPES, 'id');
  G.PRODUCTS = PRODUCTS;
  G.PRODUCTS_BY_ID = G.U.by(PRODUCTS, 'id');
  G.productName = function (def, sectorId) {
    return (def.names && def.names[sectorId]) || def.name;
  };
})(globalThis.GOES || (globalThis.GOES = {}));
