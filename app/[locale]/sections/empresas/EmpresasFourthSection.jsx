import { Textura } from "../../components";
import Link from "next/link";
import { MdOutlineRemoveRedEye } from "react-icons/md";

export const EmpresasFourthSection = () => {
    return (
        <section id="empresasFourthSection">
            <h2>una propuesta <br /> para cada necesidad</h2>
            <div>
                <article>
                    <h3>misión equipo <span>Competencia real que revela cómo funciona tu equipo</span></h3>
                    <div>
                        <p>JUEGO</p>
                        <ul>
                            <li>60 min de juego en salas en simultáneo</li>
                            <li>Hasta 37 personas (6 experiencias en paralelo)</li>
                            <li>Equipos divididos en distintos turnos</li>
                            <li>Ranking final</li>
                            <li>Ideal para grupos que quieren ir directo a jugar</li>
                            <li>No incluye uso de salón exclusivo</li>
                            <li>Para grupos chicos se puede gestionar online</li>
                        </ul>
                        <Link href={'/'}>Consultar</Link>
                        <Link href={'/'}>Ver más <MdOutlineRemoveRedEye size={24} /></Link>
                    </div>
                </article>


                <article>
                    <h3>experiencia total <span>Un evento distinto que tu equipo realmente disfruta</span></h3>
                    <div>
                        <p>JUEGO + SALON + PICOTEO</p>
                        <ul>
                            <li>Básico: 60 + 45 min · Picoteo</li>
                            <li>Plus: 60 + 120 min · Pizza, picada o pernil</li>
                            <li>Premium: 60 + 150 min · Catering completo</li>
                            <li>15 a 50 personas</li>
                            <li>Espacio exclusivo</li>
                        </ul>
                        <Link href={'/'}>Consultar</Link>
                        <Link href={'/'}>Ver más <MdOutlineRemoveRedEye size={24} /></Link>
                    </div>
                </article>


                <article>
                    <h3>JORNADA GH <span>Trabajá como siempre. Terminá como nunca</span></h3>
                    <div>
                        <p>JUEGO + SALON + PICOTEO</p>
                        <ul>
                            <li>Uso del salón como espacio de trabajo</li>
                            <li>Proyector + dinámica de reunión</li>
                            <li>Experiencia de juego incluida</li>
                            <li>Ideal para offsites, planning o equipos creativos</li>
                            <li>Combina productividad + team building</li>
                            <li>Se puede sumar catering o coffee break</li>
                        </ul>
                        <Link href={'/'}>Consultar</Link>
                        <Link href={'/'}>Ver más <MdOutlineRemoveRedEye size={24} /></Link>
                    </div>
                </article>


                <article>
                    <h3>assessment <br /> center <span>No te quedes con el CV. Mirá cómo actúan de verdad</span></h3>
                    <div>
                        <ul>
                            <li>Juego en situaciones reales</li>
                            <li>Observación del equipo en acción</li>
                            <li>Devolución con insights clave</li>
                            <li>Liderazgo</li>
                            <li>Comunicación</li>
                            <li>Toma de decisiones</li>
                            <li>Ideal para selección y desarrollo de equipos</li>
                        </ul>
                        <Link href={'/'}>Consultar</Link>
                        <Link href={'/'}>Ver más <MdOutlineRemoveRedEye size={24} /></Link>
                    </div>
                </article>


                <article>
                    <h3>game house <br />a domicilio <span>Llevamos la experiencia a tu empresa o evento</span></h3>
                    <div>
                        <ul>
                            <li>Instalamos el juego en tu espacio</li>
                            <li>Dinámica adaptada al equipo</li>
                            <li>Experiencia lista para jugar</li>
                            <li>Ideal para oficinas, eventos o activaciones</li>
                            <li>No requiere traslado del equipo</li>
                        </ul>
                        <Link href={'/'}>Consultar</Link>
                        <Link href={'/'}>Ver más <MdOutlineRemoveRedEye size={24} /></Link>
                    </div>
                </article>


                <article>
                    <h3>experiencia a <br />medida <span>Diseñamos algo único para tu equipo</span></h3>
                    <div>
                        <ul>
                            <li>Adaptamos la experiencia a tu objetivo</li>
                            <li>Posibilidad de reservar todo el espacio</li>
                            <li>Eventos corporativos</li>
                            <li>Lanzamientos de producto/marca</li>
                            <li>Integraciones</li>
                            <li>Experiencias temáticas</li>
                        </ul>
                        <Link href={'/'}>Consultar</Link>
                        <Link href={'/'}>Ver más <MdOutlineRemoveRedEye size={24} /></Link>
                    </div>
                </article>
            </div>
        </section>
    );
};
