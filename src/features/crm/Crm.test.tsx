import { render as rtlRender, screen, waitFor } from '@testing-library/react'
import type { ReactElement } from 'react'
import { MemoryRouter } from 'react-router'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const d = vi.hoisted(() => ({
  moverEtapa: vi.fn(),
  guardarCliente: vi.fn(),
  actividadesDe: vi.fn(),
  listarClientes: vi.fn(),
  listarOportunidades: vi.fn(),
  borrarCliente: vi.fn(),
}))
vi.mock('../../lib/supabase', () => ({ supabase: { from: vi.fn(), auth: {} } }))
vi.mock('./datos', async (orig) => ({ ...(await orig<typeof import('./datos')>()), ...d }))
vi.mock('../presupuestos/datos', async (orig) => ({ ...(await orig<typeof import('../presupuestos/datos')>()), listarPresupuestos: vi.fn().mockResolvedValue([]) }))

import { leerBorrador } from '../../lib/sesion'
import type { Cliente, Oportunidad } from '../../lib/tipos-bd'
import { Crm } from './Crm'
import { Ficha } from './Ficha'
import { FormCliente } from './FormCliente'
import { Pipeline } from './Pipeline'

// La ficha lleva enlaces a Presupuestos: se monta dentro de un router de prueba.
const render = (ui: ReactElement) => rtlRender(ui, { wrapper: MemoryRouter })

const base = { created_at: '2026-11-01T00:00:00Z', updated_at: '2026-11-01T00:00:00Z', owner_id: 'o' }
const cli: Cliente = { ...base, id: '11111111-1111-4111-8111-111111111111', nombre: 'Marca ficticia', empresa: null, email: null, telefono: null, sector: null, origen: null, notas: null }
const op = (p: Partial<Oportunidad>): Oportunidad => ({
  ...base, id: '22222222-2222-4222-8222-222222222222', cliente_id: cli.id, titulo: 'Web nueva', servicios: ['web'],
  etapa: 'nuevo', valor_estimado: 100, proximo_paso: null, proximo_paso_fecha: null, notas: null, ...p,
})

beforeEach(() => Object.values(d).forEach((f) => f.mockReset()))

describe('Pipeline', () => {
  it('agrupa por etapa y marca los pasos vencidos', () => {
    render(<Pipeline clientes={[cli]} oportunidades={[op({ proximo_paso_fecha: '2000-01-01' }), op({ id: '3', titulo: 'Cerrada', etapa: 'ganada', proximo_paso_fecha: '2000-01-01' })]} alCambiar={vi.fn()} alAbrir={vi.fn()} />)
    expect(screen.getAllByText(/Vencido/)).toHaveLength(1)
    expect(screen.getByRole('heading', { level: 2, name: /Ganada/ })).toBeInTheDocument()
  })

  it('Mover a cambia la etapa y avisa; un fallo muestra el mensaje', async () => {
    const alCambiar = vi.fn()
    d.moverEtapa.mockResolvedValueOnce(op({ etapa: 'propuesta' }))
    render(<Pipeline clientes={[cli]} oportunidades={[op({})]} alCambiar={alCambiar} alAbrir={vi.fn()} />)
    await userEvent.selectOptions(screen.getByLabelText('Mover «Web nueva» a'), 'propuesta')
    expect(d.moverEtapa).toHaveBeenCalledWith(op({}).id, 'propuesta')
    await waitFor(() => expect(alCambiar).toHaveBeenCalled())

    d.moverEtapa.mockRejectedValueOnce(new Error('No se pudo mover la oportunidad'))
    await userEvent.selectOptions(screen.getByLabelText('Mover «Web nueva» a'), 'perdida')
    expect(await screen.findByRole('alert')).toHaveTextContent('No se pudo mover la oportunidad')
  })
})

describe('FormCliente', () => {
  it('no envía sin nombre y muestra el error', async () => {
    render(<FormCliente alGuardar={vi.fn()} alCancelar={vi.fn()} />)
    await userEvent.click(screen.getByRole('button', { name: 'Guardar' }))
    expect(await screen.findByText('Obligatorio')).toBeInTheDocument()
    expect(d.guardarCliente).not.toHaveBeenCalled()
  })

  it('rechaza un correo no válido y guarda uno correcto', async () => {
    d.guardarCliente.mockResolvedValue(cli)
    const alGuardar = vi.fn()
    render(<FormCliente alGuardar={alGuardar} alCancelar={vi.fn()} />)
    await userEvent.type(screen.getByLabelText(/Nombre/), 'Marca ficticia')
    await userEvent.type(screen.getByLabelText(/Correo/), 'mal')
    await userEvent.click(screen.getByRole('button', { name: 'Guardar' }))
    expect(await screen.findByText('Correo no válido')).toBeInTheDocument()
    await userEvent.clear(screen.getByLabelText(/Correo/))
    await userEvent.click(screen.getByRole('button', { name: 'Guardar' }))
    await waitFor(() => expect(alGuardar).toHaveBeenCalledWith(cli))
  })
})

describe('Ficha', () => {
  it('muestra el historial del cliente', async () => {
    d.actividadesDe.mockResolvedValue([{ ...base, id: 'a', cliente_id: cli.id, oportunidad_id: null, tipo: 'nota', texto: 'Primera llamada', fecha: '2026-11-02T10:00:00Z' }])
    render(<Ficha cliente={cli} oportunidades={[op({})]} alEditar={vi.fn()} alNuevaOportunidad={vi.fn()} alAbrirOportunidad={vi.fn()} alCerrar={vi.fn()} alBorrado={vi.fn()} />)
    expect(await screen.findByText('Primera llamada')).toBeInTheDocument()
  })

  it('borrar cliente pide confirmación, avisa de lo que se borra y se puede cancelar', async () => {
    d.actividadesDe.mockResolvedValue([])
    d.borrarCliente.mockResolvedValue(undefined)
    const alBorrado = vi.fn()
    render(<Ficha cliente={cli} oportunidades={[op({})]} alEditar={vi.fn()} alNuevaOportunidad={vi.fn()} alAbrirOportunidad={vi.fn()} alCerrar={vi.fn()} alBorrado={alBorrado} />)
    await userEvent.click(screen.getByRole('button', { name: 'Borrar cliente' }))
    expect(screen.getByRole('alertdialog')).toHaveTextContent(/su oportunidad y su historial.*No se puede deshacer/)
    expect(screen.getByRole('button', { name: 'Cancelar' })).toHaveFocus()
    await userEvent.click(screen.getByRole('button', { name: 'Cancelar' }))
    expect(d.borrarCliente).not.toHaveBeenCalled()
    await userEvent.click(screen.getByRole('button', { name: 'Borrar cliente' }))
    await userEvent.click(screen.getByRole('button', { name: 'Sí, borrar definitivamente' }))
    await waitFor(() => expect(alBorrado).toHaveBeenCalledWith(cli.id))
    expect(d.borrarCliente).toHaveBeenCalledWith(cli.id)
  })
})

describe('Revisión 4.5 (Camila): teclado y foco', () => {
  it('pestañas con flechas y foco al panel al abrir y de vuelta al cerrar', async () => {
    d.listarClientes.mockResolvedValue([cli])
    d.listarOportunidades.mockResolvedValue([])
    d.actividadesDe.mockResolvedValue([])
    render(<Crm />)
    const pipeline = screen.getByRole('tab', { name: 'Pipeline' })
    expect(pipeline).toHaveAttribute('tabindex', '0')
    expect(screen.getByRole('tab', { name: 'Clientes' })).toHaveAttribute('tabindex', '-1')
    pipeline.focus()
    await userEvent.keyboard('{ArrowRight}')
    const clientes = screen.getByRole('tab', { name: 'Clientes' })
    expect(clientes).toHaveAttribute('aria-selected', 'true')
    expect(clientes).toHaveFocus()
    expect(screen.getByRole('tabpanel', { name: 'Clientes' })).toBeInTheDocument()

    await userEvent.click(await screen.findByRole('button', { name: /Marca ficticia/ }))
    await waitFor(() => expect(screen.getByRole('heading', { level: 2, name: 'Marca ficticia' })).toHaveFocus())
    await userEvent.click(screen.getByRole('button', { name: 'Cerrar' }))
    await waitFor(() => expect(screen.getByRole('button', { name: /Marca ficticia/ })).toHaveFocus())
  })

  it('un error de validación lleva el foco al campo y Cancelar descarta el borrador', async () => {
    const alCancelar = vi.fn()
    render(<FormCliente alGuardar={vi.fn()} alCancelar={alCancelar} />)
    await userEvent.click(screen.getByRole('button', { name: 'Guardar' }))
    await waitFor(() => expect(screen.getByLabelText(/Nombre/)).toHaveFocus())
    await userEvent.type(screen.getByLabelText(/Empresa/), 'Algo')
    expect(leerBorrador('crm:cliente:nuevo')).toBeTruthy()
    await userEvent.click(screen.getByRole('button', { name: 'Cancelar' }))
    expect(alCancelar).toHaveBeenCalled()
    expect(leerBorrador('crm:cliente:nuevo')).toBeFalsy()
  })
})

describe('Aviso de vencidos', () => {
  it('muestra 3 títulos y «y N más»', async () => {
    const ops = ['A', 'B', 'C', 'D', 'E'].map((t, i) => op({ id: `id${i}`, titulo: `Paso ${t}`, proximo_paso_fecha: '2000-01-01' }))
    d.listarClientes.mockResolvedValue([cli])
    d.listarOportunidades.mockResolvedValue(ops)
    render(<Crm />)
    const aviso = await screen.findByRole('status')
    expect(aviso).toHaveTextContent('5 próximos pasos vencidos: Paso A, Paso B, Paso C y 2 más')
    expect(aviso).not.toHaveTextContent('Paso D')
  })
})
