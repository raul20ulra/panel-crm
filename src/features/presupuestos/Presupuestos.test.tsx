import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { MemoryRouter, Route, Routes } from 'react-router'
import { describe, expect, it, vi } from 'vitest'

const d = vi.hoisted(() => ({ leerPresupuesto: vi.fn(), listarFuentes: vi.fn().mockResolvedValue([]) }))
vi.mock('../../lib/supabase', () => ({ supabase: { from: vi.fn(), auth: {} } }))
vi.mock('./datos', async (orig) => ({ ...(await orig<typeof import('./datos')>()), ...d }))
vi.mock('../crm/datos', async (orig) => ({ ...(await orig<typeof import('../crm/datos')>()), listarClientes: vi.fn().mockResolvedValue([]) }))

import type { Presupuesto } from '../../lib/tipos-bd'
import { Pasos } from './Asistente'
import { EditorVista } from './Editor'
import { Hoja, Imprimible } from './Imprimible'
import { aplicarReglas, validarPlantilla, type Respuestas } from './motor/plantilla'
import { validarFuente } from './motor/fuente'
import { FUENTE_PRUEBA_JSON } from './motor/prueba'
import { Tarifas } from './Tarifas'

const ID = '11111111-1111-4111-8111-111111111111'
const fuente = (() => {
  const r = validarFuente(structuredClone(FUENTE_PRUEBA_JSON))
  if (!r.ok) throw new Error('fuente')
  return r.fuente
})()
const cond = { moneda: 'EUR', impuesto_pct: 2100, incluye_impuestos: false, mostrar_impuestos: true, anticipo_pct: null, validez_dias: 30, aparte_siempre: ['Dominio y hosting'] }
const linea = { ref: 'A', nombre: 'Partida A', tipo: 'unico' as const, cantidad: 1, precio_cent: 10000, manual: false, estado: 'CONFIRMADO' }
const pres = (p: Partial<Presupuesto> = {}): Presupuesto => ({
  id: ID, owner_id: 'o', numero: 'P-2026-001', cliente_id: ID, oportunidad_id: null, plantilla_id: null, estado: 'borrador',
  respuestas: {}, lineas: [linea], condiciones: cond, descuento_tipo: null, descuento_valor: 0, fecha: '2026-11-21',
  valido_hasta: '2026-12-21', notas: null, total_unico_cent: 12100, total_mensual_cent: 0, enviado_at: null,
  created_at: '', updated_at: '', ...p,
})

const def = validarPlantilla({
  pasos: [
    { id: 'uno', titulo: 'Web', preguntas: [{ id: 'a', texto: '¿Partida A?', tipo: 'si_no' }] },
    { id: 'dos', titulo: 'Extras', preguntas: [{ id: 'n', texto: 'Secciones extra', tipo: 'numero' }] },
  ],
  reglas: [
    { si: { pregunta: 'a', es: true }, anadir: { ref: 'A' } },
    { si: { pregunta: 'n', mayor_que: 0 }, anadir: { ref: 'X-SEC', cantidad: { pregunta: 'n' } } },
  ],
})

describe('Asistente (pasos)', () => {
  it('se completa solo con teclado y produce las líneas esperadas', async () => {
    if (!def.ok) throw new Error('plantilla')
    const alTerminar = vi.fn()
    function Prueba() {
      const [paso, setPaso] = useState(0)
      const [r, setR] = useState<Respuestas>({})
      return <Pasos def={def.ok ? def.def : { pasos: [] }} paso={paso} respuestas={r} creando={false} alCambiar={(id, v) => setR((x) => ({ ...x, [id]: v }))} alIr={setPaso} alTerminar={() => alTerminar(r)} />
    }
    render(<Prueba />)
    const u = userEvent.setup()
    expect(screen.getByRole('heading', { name: 'Web' })).toHaveFocus()
    await u.tab()
    await u.keyboard(' ') // marca «¿Partida A?»
    await u.keyboard('{Enter}')
    expect(screen.getByRole('heading', { name: 'Extras' })).toHaveFocus()
    await u.tab()
    await u.keyboard('2{Enter}')
    expect(alTerminar).toHaveBeenCalledWith({ a: true, n: 2 })
    const lineas = aplicarReglas(def.def, alTerminar.mock.calls[0][0], fuente)
    expect(lineas.map((l) => [l.ref, l.cantidad])).toEqual([['A', 1], ['X-SEC', 2]])
  })
})

function vista(p: Presupuesto, extra: Partial<Parameters<typeof EditorVista>[0]> = {}) {
  const props = {
    p, cliente: null, op: null, fuente, error: '', aviso: '', ocupado: false,
    alGuardar: vi.fn(), alEnviar: vi.fn(), alReintentarCrm: vi.fn(), alEstado: vi.fn(), alOportunidad: vi.fn(), alDuplicar: vi.fn(), alBorrar: vi.fn(), ...extra,
  }
  render(<MemoryRouter><EditorVista {...props} /></MemoryRouter>)
  return props
}

describe('Editor', () => {
  it('con una línea pendiente no deja enviar y dice por qué; con precio manual sí', async () => {
    const props = vista(pres({ lineas: [{ ...linea, precio_cent: null, sugerido_cent: 7000, estado: 'PROPUESTA' }] }))
    const enviar = screen.getByRole('button', { name: 'Marcar enviado' })
    expect(enviar).toBeDisabled()
    expect(screen.getByText('Falta precio o dato: Partida A')).toBeInTheDocument()
    await userEvent.type(screen.getByLabelText('Precio unidad'), '80')
    expect(enviar).toBeEnabled()
    await userEvent.click(enviar)
    expect(props.alEnviar).toHaveBeenCalledWith(expect.objectContaining({ lineas: [expect.objectContaining({ precio_cent: 8000, manual: true })] }))
  })
  it('enviado: no se editan las líneas y se puede volver a borrador', async () => {
    const props = vista(pres({ estado: 'enviado' }))
    expect(screen.queryByLabelText('Precio unidad')).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Volver a borrador' }))
    expect(props.alEstado).toHaveBeenCalledWith('borrador')
  })
  it('descuento imposible → aviso, no un total negativo', async () => {
    vista(pres())
    await userEvent.selectOptions(screen.getByLabelText('Tipo de descuento'), 'importe')
    await userEvent.type(screen.getByLabelText('Descuento en importe'), '500')
    expect(screen.getByRole('alert')).toHaveTextContent('mayor que el subtotal')
    expect(screen.getByRole('button', { name: 'Guardar borrador' })).toBeDisabled()
  })
})

describe('Vista imprimible', () => {
  it('id inexistente → «no encontrado»', async () => {
    d.leerPresupuesto.mockResolvedValue(null)
    render(<MemoryRouter initialEntries={['/presupuestos/nada/imprimir']}><Routes><Route path="/presupuestos/:id/imprimir" element={<Imprimible />} /></Routes></MemoryRouter>)
    expect(await screen.findByRole('heading', { name: 'Presupuesto no encontrado' })).toBeInTheDocument()
  })
  it('borrador marcado, contacto, cuotas aparte y «siempre aparte»', () => {
    render(<MemoryRouter><Hoja p={pres({ lineas: [linea, { ...linea, ref: 'R', nombre: 'Cuota', tipo: 'mensual', precio_cent: 3000 }] })} cliente={null} /></MemoryRouter>)
    expect(screen.getByText('BORRADOR')).toBeInTheDocument()
    expect(screen.getByText('info@rsadesign.net')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Cuotas mensuales' })).toBeInTheDocument()
    expect(screen.getByText('Dominio y hosting')).toBeInTheDocument()
  })
  it('con pendientes muestra PENDIENTE y nunca un 0,00', () => {
    render(<MemoryRouter><Hoja p={pres({ estado: 'enviado', lineas: [{ ...linea, precio_cent: null, estado: 'PENDIENTE' }] })} cliente={null} /></MemoryRouter>)
    expect(screen.getAllByText('PENDIENTE').length).toBeGreaterThan(0)
    expect(document.body.textContent).not.toMatch(/0,00/)
    expect(screen.queryByText('BORRADOR')).not.toBeInTheDocument()
  })
})

describe('Tarifas', () => {
  it('un archivo con ID repetido muestra el error y no deja guardar', async () => {
    render(<MemoryRouter><Tarifas /></MemoryRouter>)
    const malo = structuredClone(FUENTE_PRUEBA_JSON)
    malo.extras[0].id = 'A'
    const archivo = new File([JSON.stringify(malo)], 'tarifas.json', { type: 'application/json' })
    await userEvent.upload(screen.getByLabelText('Archivo de tarifas'), archivo)
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('ID repetido: A'))
    expect(screen.getByRole('button', { name: 'Guardar como activas' })).toBeDisabled()
  })
  it('un archivo válido muestra el resumen', async () => {
    render(<MemoryRouter><Tarifas /></MemoryRouter>)
    const archivo = new File([JSON.stringify(FUENTE_PRUEBA_JSON)], 'tarifas.json', { type: 'application/json' })
    await userEvent.upload(screen.getByLabelText('Archivo de tarifas'), archivo)
    expect(await screen.findByText(/conceptos:/)).toHaveTextContent('7 confirmados')
    expect(screen.getByRole('button', { name: 'Guardar como activas' })).toBeEnabled()
  })
})

describe('revisión final (interfaz)', () => {
  const libre = (nombre: string, precio_cent: number | null) => ({ ref: null, nombre, tipo: 'unico' as const, cantidad: 1, precio_cent, manual: true, estado: 'MANUAL' })
  it('vaciar el precio quita el importe (no se queda el anterior)', async () => {
    vista(pres({ lineas: [libre('Libre', null)] }))
    const campoPrecio = screen.getByLabelText('Precio unidad')
    await userEvent.type(campoPrecio, '500')
    expect(screen.getByRole('button', { name: 'Marcar enviado' })).toBeEnabled()
    await userEvent.clear(campoPrecio)
    expect(screen.getByRole('button', { name: 'Marcar enviado' })).toBeDisabled()
  })
  it('al quitar una línea, la siguiente conserva su propio precio', async () => {
    vista(pres({ lineas: [libre('Primera', 1000), libre('Segunda', 2000)] }))
    await userEvent.click(screen.getByRole('button', { name: 'Quitar Primera' }))
    expect(screen.getByLabelText('Precio unidad')).toHaveValue('20,00')
  })
  it('la moneda se puede escribir letra a letra', async () => {
    vista(pres({ condiciones: { ...cond, moneda: null } }))
    const m = screen.getByLabelText(/Moneda/)
    await userEvent.type(m, 'eur')
    expect(m).toHaveValue('EUR')
    expect(screen.queryByText('Falta precio o dato: Moneda')).not.toBeInTheDocument()
  })
  it('con cambios sin guardar no deja imprimir ni duplicar', async () => {
    vista(pres())
    await userEvent.type(screen.getByLabelText('Notas para el cliente'), 'x')
    expect(screen.getByText(/Cambios sin guardar/)).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /Vista para imprimir/ })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Duplicar como nuevo' })).toBeDisabled()
  })
  it('descuento no válido → aviso y no deja guardar', async () => {
    vista(pres())
    await userEvent.selectOptions(screen.getByLabelText('Tipo de descuento'), 'pct')
    await userEvent.type(screen.getByLabelText('Descuento en %'), '150')
    expect(screen.getByText('Descuento no válido')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Guardar borrador' })).toBeDisabled()
  })
  it('impuestos que no se muestran no aparecen en el PDF', () => {
    render(<MemoryRouter><Hoja p={pres({ condiciones: { ...cond, incluye_impuestos: true, impuesto_pct: null, mostrar_impuestos: false } })} cliente={null} /></MemoryRouter>)
    expect(document.body.textContent).not.toMatch(/[Ii]mpuesto/)
  })
})

describe('descuento o promoción (petición de Raúl)', () => {
  const sinImp = { ...cond, incluye_impuestos: true, impuesto_pct: null, mostrar_impuestos: false, anticipo_pct: 3500 }
  it('orden: Total → Anticipo (sobre el precio final) → Descuento o promoción (concepto) → Precio final', () => {
    render(<MemoryRouter><Hoja p={pres({ lineas: [{ ...linea, precio_cent: 100000 }], condiciones: { ...sinImp, descuento_concepto: 'Promoción de apertura' }, descuento_tipo: 'importe', descuento_valor: 20000 })} cliente={null} /></MemoryRouter>)
    const texto = (document.querySelector('.hoja-impresion')?.textContent ?? '').replace(/\s/g, ' ')
    const pos = ['Total', 'Anticipo (35 % del precio final)', 'Promoción de apertura', 'Precio final'].map((t) => texto.indexOf(t))
    expect(pos.every((x) => x >= 0)).toBe(true)
    expect([...pos].sort((a, b) => a - b)).toEqual(pos)
    expect(texto).toContain('280,00 €') // 35 % de 800,00 (precio final)
    expect(texto).toContain('− 200,00 €')
    expect(texto).toContain('800,00 €')
  })
  it('sin descuento no sale «Precio final» repetido', () => {
    render(<MemoryRouter><Hoja p={pres({ condiciones: sinImp })} cliente={null} /></MemoryRouter>)
    expect(screen.queryByText('Precio final')).not.toBeInTheDocument()
  })
  it('el concepto se escribe en el editor, debajo del anticipo, y se guarda', async () => {
    const props = vista(pres({ condiciones: sinImp }))
    const anticipo = screen.getByText(/Anticipo \(35 %\)/)
    await userEvent.selectOptions(screen.getByLabelText('Tipo de descuento'), 'importe')
    await userEvent.type(screen.getByLabelText('Descuento en importe'), '10')
    const concepto = screen.getByLabelText('Concepto (opcional)')
    expect(anticipo.compareDocumentPosition(concepto) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    await userEvent.type(concepto, 'Promoción de apertura')
    await userEvent.click(screen.getByRole('button', { name: 'Guardar borrador' }))
    expect(props.alGuardar).toHaveBeenCalledWith(expect.objectContaining({
      descuento: { tipo: 'importe', valor: 1000 },
      condiciones: expect.objectContaining({ descuento_concepto: 'Promoción de apertura' }),
    }))
  })
})
