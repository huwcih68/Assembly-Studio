import {t} from '../i18n';
import type {ButtonHTMLAttributes,ReactNode} from 'react';
import {useEffect,useRef} from 'react';
import {X} from 'lucide-react';
export function IconButton({label,children,...props}:ButtonHTMLAttributes<HTMLButtonElement>&{label:string}){return <button type="button" title={label} aria-label={label} {...props} className={'icon-button '+(props.className??'')}>{children}</button>}
export function Modal({title,children,onClose}:{title:string;children:ReactNode;onClose:()=>void}){const ref=useRef<HTMLDialogElement>(null);useEffect(()=>{const previous=document.activeElement as HTMLElement|null;ref.current?.showModal();return()=>previous?.focus()},[]);return <dialog ref={ref} className="modal" onCancel={onClose} onClick={e=>{if(e.target===ref.current)onClose()}}><div className="modal-title"><h2>{title}</h2><IconButton label={t('Close dialog')} onClick={onClose}><X size={18}/></IconButton></div>{children}</dialog>}
export function Empty({title,children}:{title:string;children?:ReactNode}){return <div className="empty-state"><strong>{title}</strong>{children&&<p>{children}</p>}</div>}
