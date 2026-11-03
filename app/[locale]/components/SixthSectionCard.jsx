import { motion } from "framer-motion";
import Image from "next/image";
import { IoIosStar } from "react-icons/io";

export const SixthSectionCard = ({imageUrl, imageBgColor, name, userDesc, opinion, reviewTime = "", reviewStatus = "", bgColor, bRadius, position = 'relative', width = '360px', height = 'fit-content', opacity = 1, cardOpacity = 1, top = null, left = null, right = null, bottom = null, x = 0, y = 0, scale = 1, onClick}) => {
    return (
        <motion.article onClick={onClick} style={{backgroundColor: bgColor, borderRadius: bRadius, position: position, width: width, top: top, left: left, right: right, bottom: bottom, x: x, y: y, scale, opacity: cardOpacity, cursor: onClick ? 'pointer' : 'default'}} className="sixthSectionCard">
            <motion.div style={{opacity: opacity, backgroundColor: imageBgColor}} className="sixthSectionCardImage">
                <p>{imageUrl}</p>
            </motion.div>
            <motion.div style={{opacity: opacity}} className="sixthSectionCardContent">
                <p className="sixthSectionCardName">{name}</p>
                <p className="sixthSectionCardDesc">{userDesc}</p>
                <div className="sixthSectionCardInfo">
                    <IoIosStar />
                    <IoIosStar />
                    <IoIosStar />
                    <IoIosStar />
                    <IoIosStar />
                    <p>
                        {reviewTime}
                    </p>
                    <p>{reviewStatus}</p>
                </div>
                <p className="sixthSectionCardOpinion">{opinion}</p>
            </motion.div>
        </motion.article>
    );
};
