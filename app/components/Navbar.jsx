import Image from "next/image"
import Link from "next/link"

export const Navbar = () => {
    return <nav>
        <Image src="/logo.png" alt="Logo" width={119} height={44} />

        <div>
            <Link href={'/sedes'}>Sedes</Link>
            <Link href={'/'}>Empresas</Link>
            <Link href={'/'}>Cumpleaños</Link>
            <Link href={'/'}>Gift Card</Link>
        </div>

        <div>
            <Link className="button-g" href={'/'}>Ver turnos</Link>
            <p>Es</p>
        </div>
    </nav>
}