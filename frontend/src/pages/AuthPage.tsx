import React from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import AuthShell from '../components/AuthShell'
import { LoginCard } from './LoginPage'
import { RegisterCard } from './RegisterPage'
import { useReducedMotion } from '../landing/hooks/useReducedMotion'

/**
 * /login and /register share one card that flips in 3D. The URL still changes (so refresh, links and the
 * back button work); the card turns to show the matching side.
 */
export const AuthPage: React.FC = () => {
  const { pathname, state } = useLocation()
  const navigate = useNavigate()
  const reduced = useReducedMotion()
  const flipped = pathname === '/register'

  const face: React.CSSProperties = { gridArea: '1 / 1', backfaceVisibility: 'hidden', WebkitBackfaceVisibility: 'hidden' }

  return (
    <AuthShell>
      <div style={{ perspective: '1800px' }}>
        <div
          style={{
            display: 'grid',
            transformStyle: 'preserve-3d',
            transition: reduced ? 'none' : 'transform 0.9s cubic-bezier(0.22, 1, 0.36, 1)',
            transform: flipped ? 'rotateY(180deg)' : 'rotateY(0deg)',
          }}
        >
          <div style={face} className="self-center" inert={flipped} aria-hidden={flipped}>
            <LoginCard onSwitch={() => navigate('/register', { state })} />
          </div>
          <div style={{ ...face, transform: 'rotateY(180deg)' }} className="self-center" inert={!flipped} aria-hidden={!flipped}>
            <RegisterCard onSwitch={() => navigate('/login', { state })} />
          </div>
        </div>
      </div>
    </AuthShell>
  )
}

export default AuthPage
