import { IoIosStar } from "react-icons/io";
import { FcGoogle } from "react-icons/fc";

export const SixthSectionCard = ({imageUrl, imageBgColor, name, userDesc, opinion, reviewTime = "", reviewStatus = "", rating = 5, googleLogo = false, bgColor, bRadius, position = 'relative', width = '360px', height = 'fit-content', opacity = 1, cardOpacity = 1, top = null, left = null, right = null, bottom = null, x = 0, y = 0, scale = 1, onClick}) => {
    return (
        <article onClick={onClick} style={{backgroundColor: bgColor, borderRadius: bRadius, position: position, width: width, top: top, left: left, right: right, bottom: bottom, transform: x || y || scale !== 1 ? `translate(${typeof x === "number" ? `${x}px` : x}, ${typeof y === "number" ? `${y}px` : y}) scale(${scale})` : undefined, opacity: cardOpacity, cursor: onClick ? 'pointer' : 'default'}} className="sixthSectionCard">
            {googleLogo && <span className="sixthSectionCardGoogleLogo" aria-label="Google"><FcGoogle /></span>}
            <div style={{opacity: opacity, backgroundColor: imageBgColor}} className="sixthSectionCardImage">
                <p>{imageUrl}</p>
            </div>
            <div style={{opacity: opacity}} className="sixthSectionCardContent">
                <p className="sixthSectionCardName">{name}</p>
                <p className="sixthSectionCardDesc">{userDesc}</p>
                <div className="sixthSectionCardInfo">
                    {Array.from({length: rating}, (_, index) => <IoIosStar key={index} />)}
                    <p>
                        {reviewTime}
                    </p>
                    {reviewStatus && <p>{reviewStatus}</p>}
                </div>
                <p className="sixthSectionCardOpinion">{opinion}</p>
            </div>
        </article>
    );
};
