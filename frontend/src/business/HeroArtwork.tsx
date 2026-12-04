import { CheckCircleOutlined, SafetyCertificateOutlined } from '@ant-design/icons';

export function HeroArtwork() {
  return <div className="hero-art" aria-hidden="true">
    <div className="hero-orbit hero-orbit--one" /><div className="hero-orbit hero-orbit--two" /><span className="hero-sun" />
    <svg className="hero-landscape" viewBox="0 0 560 400" fill="none">
      <ellipse cx="290" cy="352" rx="190" ry="24" fill="#C9D9C8" opacity=".45" />
      <path d="M69 320C125 237 168 243 226 267C305 301 374 242 481 291L503 344H65L69 320Z" fill="#C3D3B8" />
      <path d="M87 340C186 299 258 295 348 323C402 338 436 319 485 327L497 350H80L87 340Z" fill="#99B19A" />
      <path d="M173 202L284 111L396 202V323H173V202Z" fill="#F6F0E2" /><path d="M166 205L284 106L405 205" stroke="#385E4C" strokeWidth="15" strokeLinecap="round" strokeLinejoin="round" /><path d="M284 128L386 211V323H284V128Z" fill="#EAE1CC" />
      <rect x="261" y="250" width="49" height="73" rx="24.5" fill="#9CA889" /><rect x="199" y="213" width="39" height="44" rx="19.5" fill="#B9CABC" /><path d="M219 215V256M201 235H236" stroke="#F8F3E7" strokeWidth="5" />
      <rect x="332" y="213" width="32" height="44" rx="16" fill="#B9CABC" /><path d="M348 215V256M333 235H362" stroke="#F8F3E7" strokeWidth="5" /><rect x="343" y="133" width="22" height="39" rx="2" fill="#426B56" />
      <path d="M127 331V221M123 275L106 259M129 290L150 270" stroke="#59755C" strokeWidth="6" strokeLinecap="round" /><ellipse cx="128" cy="219" rx="34" ry="58" fill="#739378" /><ellipse cx="113" cy="219" rx="18" ry="45" fill="#8AA488" />
      <path d="M436 334V257" stroke="#59755C" strokeWidth="5" strokeLinecap="round" /><ellipse cx="436" cy="249" rx="26" ry="43" fill="#75967E" /><path d="M285 321L263 350H323L308 321" fill="#E8DCC2" />
      <circle cx="227" cy="290" r="11" fill="#D8AB81" /><path d="M211 328V313C211 293 243 293 243 313V328" fill="#D4B57C" /><path d="M217 330V343M235 330V343" stroke="#56705D" strokeWidth="7" strokeLinecap="round" />
      <circle cx="335" cy="286" r="11" fill="#D8AB81" /><path d="M320 328V307C320 288 351 288 351 307V328" fill="#456F5C" /><path d="M326 330V343M344 330V343" stroke="#354F43" strokeWidth="7" strokeLinecap="round" />
      <circle cx="281" cy="307" r="9" fill="#DFB58E" /><path d="M268 337V323C268 308 294 308 294 323V337" fill="#F9F4E8" /><path d="M274 338V347M287 338V347" stroke="#8B9C7B" strokeWidth="6" strokeLinecap="round" /><path d="M240 311L266 324M319 307L295 324" stroke="#D7B188" strokeWidth="7" strokeLinecap="round" />
      <path d="M255 70C269 60 278 59 290 67M380 93C392 83 402 83 412 89" stroke="#91A58C" strokeWidth="3" strokeLinecap="round" />
    </svg>
    <div className="floating-note floating-note--top"><span className="floating-icon"><SafetyCertificateOutlined /></span><div><strong>把安心，放在身边</strong><small>每一种生活，都值得被守护</small></div></div>
    <div className="floating-note floating-note--bottom"><span className="tiny-check"><CheckCircleOutlined /></span><div><strong>一家人的保障，心中有数</strong><small>选保障 · 管保单 · 查进度</small></div></div><span className="hero-caption">FOR YOU. FOR FAMILY.</span>
  </div>;
}
