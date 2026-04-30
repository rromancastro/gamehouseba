export const Video = ({ src }) => {
    return <video autoPlay muted loop playsInline preload="metadata" aria-hidden="true" style={{height: '100%', width: '100%', objectFit: 'cover'}}>
        <source src={src} type="video/mp4" />
    </video>
}