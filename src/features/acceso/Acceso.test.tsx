import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const auth = vi.hoisted(() => ({
  signInWithPassword: vi.fn(),
  signOut: vi.fn(async () => ({ error: null })),
  mfa: {
    listFactors: vi.fn(),
    enroll: vi.fn(),
    unenroll: vi.fn(async () => ({ error: null })),
    challengeAndVerify: vi.fn(),
  },
}))
vi.mock('../../lib/supabase', () => ({ supabase: { auth } }))

import { Acceso } from './Acceso'

beforeEach(() => vi.clearAllMocks())

describe('Acceso', () => {
  it('fuera → formulario de entrada; un error se muestra genérico', async () => {
    auth.signInWithPassword.mockResolvedValue({ data: {}, error: new Error('Invalid login credentials') })
    render(<Acceso estado="fuera" salir={async () => {}} />)
    await userEvent.type(screen.getByLabelText('Correo'), 'a@b.co')
    await userEvent.type(screen.getByLabelText('Contraseña'), 'secreta-larga')
    await userEvent.click(screen.getByRole('button', { name: 'Entrar' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('No se pudo entrar')
    expect(screen.queryByText(/Invalid login/)).toBeNull()
  })

  it('mfa con un TOTP verificado → pide el código', async () => {
    auth.mfa.listFactors.mockResolvedValue({
      data: { all: [{ id: 'f1', factor_type: 'totp', status: 'verified' }], totp: [{ id: 'f1' }] },
      error: null,
    })
    auth.mfa.challengeAndVerify.mockResolvedValue({ data: {}, error: null })
    render(<Acceso estado="mfa" salir={async () => {}} />)
    await userEvent.type(await screen.findByLabelText('Código de 6 cifras'), '123456')
    await userEvent.click(screen.getByRole('button', { name: 'Verificar' }))
    expect(auth.mfa.challengeAndVerify).toHaveBeenCalledWith({ factorId: 'f1', code: '123456' })
  })

  it('mfa sin TOTP → enrolar (borra antes los factores sin verificar)', async () => {
    auth.mfa.listFactors.mockResolvedValue({
      data: { all: [{ id: 'viejo', factor_type: 'totp', status: 'unverified' }], totp: [] },
      error: null,
    })
    auth.mfa.enroll.mockResolvedValue({
      data: { id: 'nuevo', totp: { qr_code: 'data:image/svg+xml;utf-8,<svg/>', secret: 'ABC', uri: 'otpauth://x' } },
      error: null,
    })
    render(<Acceso estado="mfa" salir={async () => {}} />)
    await userEvent.click(await screen.findByRole('button', { name: 'Configurar el segundo factor' }))
    expect(await screen.findByRole('img', { name: /QR/ })).toBeInTheDocument()
    expect(auth.mfa.unenroll).toHaveBeenCalledWith({ factorId: 'viejo' })
    expect(auth.mfa.enroll).toHaveBeenCalledWith(expect.objectContaining({ factorType: 'totp' }))
  })
})
