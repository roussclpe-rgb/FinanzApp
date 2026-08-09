import { useEffect, useId, useState } from 'react'
import { CircleHelp, X } from 'lucide-react'

export function ContextualHelp({ content }) {
  const [open, setOpen] = useState(false)
  const id = useId()
  useEffect(() => {
    const close = (event) => { if (event.key === 'Escape') setOpen(false) }
    window.addEventListener('keydown', close)
    return () => window.removeEventListener('keydown', close)
  }, [])
  return <span className="contextual-help"><button type="button" className="contextual-help-trigger" onClick={() => setOpen(!open)} aria-expanded={open} aria-controls={id}><CircleHelp size={16} aria-hidden="true"/>¿Qué significa?</button>{open && <aside id={id} className="contextual-help-popover" role="dialog" aria-label={content.title}><div className="contextual-help-head"><h3>{content.title}</h3><button type="button" className="icon-button" onClick={() => setOpen(false)} aria-label="Cerrar ayuda"><X size={16}/></button></div><p>{content.description}</p><div><b>Ejemplo</b><p>{content.example}</p></div>{content.note && <div className="contextual-help-note"><b>Importante</b><p>{content.note}</p></div>}</aside>}</span>
}
