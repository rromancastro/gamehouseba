"use client";
import Image from "next/image";
import Link from "next/link";
import { FaInstagram, FaWhatsapp} from "react-icons/fa";
import { MdMailOutline } from "react-icons/md";
import { LinkComponent } from "./LinkComponent";
import { Textura } from "./Textura";
import { useTranslations } from "next-intl";
import { AiOutlineYoutube } from "react-icons/ai";
import { RiFacebookFill } from "react-icons/ri";

export const Footer = () => {
  const t = useTranslations("footer");

  return (
    <footer id="footer">
      <article>
        <h3>{t("where")}</h3>
        <p>
          <Link
            href={"https://maps.app.goo.gl/fWmcbpJ12GNTUyL56"}
            target="_blank"
          >
            {t("locations.recoleta.name")}{" "}
            <svg
              width="40"
              height="40"
              viewBox="0 0 40 40"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
            >
              <path
                d="M29.4282 8.84003C24.2216 3.71836 15.7799 3.71836 10.5732 8.84003C9.33705 10.0478 8.35476 11.4904 7.6841 13.0832C7.01345 14.676 6.66797 16.3868 6.66797 18.115C6.66797 19.8433 7.01345 21.5541 7.6841 23.1468C8.35476 24.7396 9.33705 26.1823 10.5732 27.39L19.9999 36.665L29.4282 27.39C30.6644 26.1823 31.6467 24.7396 32.3174 23.1468C32.988 21.5541 33.3335 19.8433 33.3335 18.115C33.3335 16.3868 32.988 14.676 32.3174 13.0832C31.6467 11.4904 30.6644 10.0478 29.4282 8.84003ZM19.9999 22.4984C18.8866 22.4984 17.8416 22.065 17.0532 21.2784C16.2728 20.4963 15.8345 19.4365 15.8345 18.3317C15.8345 17.2268 16.2728 16.1671 17.0532 15.385C17.8399 14.5984 18.8866 14.165 19.9999 14.165C21.1132 14.165 22.1599 14.5984 22.9466 15.385C23.727 16.1671 24.1653 17.2268 24.1653 18.3317C24.1653 19.4365 23.727 20.4963 22.9466 21.2784C22.1599 22.065 21.1132 22.4984 19.9999 22.4984Z"
                fill="#C6EF4C"
              />
            </svg>
            <span>{t("locations.recoleta.address")} </span>
          </Link>
          <Link
            href={"https://maps.app.goo.gl/waS9NMFjGD4RXT9F6"}
            target="_blank"
          >
            {t("locations.palermo.name")}{" "}
            <svg
              width="40"
              height="40"
              viewBox="0 0 40 40"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
            >
              <path
                d="M29.4282 8.84003C24.2216 3.71836 15.7799 3.71836 10.5732 8.84003C9.33705 10.0478 8.35476 11.4904 7.6841 13.0832C7.01345 14.676 6.66797 16.3868 6.66797 18.115C6.66797 19.8433 7.01345 21.5541 7.6841 23.1468C8.35476 24.7396 9.33705 26.1823 10.5732 27.39L19.9999 36.665L29.4282 27.39C30.6644 26.1823 31.6467 24.7396 32.3174 23.1468C32.988 21.5541 33.3335 19.8433 33.3335 18.115C33.3335 16.3868 32.988 14.676 32.3174 13.0832C31.6467 11.4904 30.6644 10.0478 29.4282 8.84003ZM19.9999 22.4984C18.8866 22.4984 17.8416 22.065 17.0532 21.2784C16.2728 20.4963 15.8345 19.4365 15.8345 18.3317C15.8345 17.2268 16.2728 16.1671 17.0532 15.385C17.8399 14.5984 18.8866 14.165 19.9999 14.165C21.1132 14.165 22.1599 14.5984 22.9466 15.385C23.727 16.1671 24.1653 17.2268 24.1653 18.3317C24.1653 19.4365 23.727 20.4963 22.9466 21.2784C22.1599 22.065 21.1132 22.4984 19.9999 22.4984Z"
                fill="#C6EF4C"
              />
            </svg>
            <span>{t("locations.palermo.address")} </span>
          </Link>
        </p>
      </article>

      <article>
        <Image
          src="/logo-colorido.png"
          alt={t("logoAlt")}
          width={486}
          height={181}
        />
      </article>

      <article>
        <div>
          <h3>{t("social")}</h3>

          <div>
            <Link
              target="_blank"
              href={"https://www.instagram.com/gamehouseba/"}
            >
              <FaInstagram />
            </Link>
            <Link
              target="_blank"
              href={"https://www.facebook.com/gamehouseba/"}
            >
              <RiFacebookFill />
            </Link>
            <Link target="_blank" href={"https://www.youtube.com/@gamehouseba"}>
              <AiOutlineYoutube />
            </Link>
          </div>
        </div>

        <div>
          <h3>{t("contact")}</h3>
          <div>
            <p className="emailFooter">
              <MdMailOutline />
              <span>
                hola@gamehouseba.com{" "}
                <svg
                  onClick={() =>
                    navigator.clipboard.writeText("hola@gamehouseba.com")
                  }
                  width="20"
                  height="20"
                  viewBox="0 0 20 20"
                  fill="none"
                  xmlns="http://www.w3.org/2000/svg"
                >
                  <path
                    d="M16.667 1.66663H8.33366C7.41699 1.66663 6.66699 2.41663 6.66699 3.33329V11.6666C6.66699 12.5833 7.41699 13.3333 8.33366 13.3333H16.667C17.5837 13.3333 18.3337 12.5833 18.3337 11.6666V3.33329C18.3337 2.41663 17.5837 1.66663 16.667 1.66663ZM16.667 11.6666H8.33366V3.33329H16.667V11.6666Z"
                    fill="#0A001A"
                  />
                  <path
                    d="M11.667 16.6666H3.33366V8.33329H5.00033V6.66663H3.33366C2.41699 6.66663 1.66699 7.41663 1.66699 8.33329V16.6666C1.66699 17.5833 2.41699 18.3333 3.33366 18.3333H11.667C12.5837 18.3333 13.3337 17.5833 13.3337 16.6666V15H11.667V16.6666Z"
                    fill="#0A001A"
                  />
                </svg>
              </span>
            </p>
            <Link
              target="_blank"
              href={"https://wa.me/5491164990581?text=Hola!"}
            >
              <FaWhatsapp />
            </Link>
          </div>
        </div>
        <p>
          {t("email")} <br />
          {t("phone")}
        </p>

        <Link
          className="button-g"
          target="_blank"
          href={"https://wa.me/5491164990581?text=Hola!"}
        >
          {t("consultButton")}
        </Link>
      </article>

      <article>
        <p>{t("copyright")}</p>

        <Image
          src="/logo-llave.png"
          alt={t("logoAlt")}
          width={486}
          height={181}
        />
        <p className="footerUtilityLinks">
          <LinkComponent href={"/politicas-de-privacidad"} target="_blank">
            {t("privacy")}
          </LinkComponent>
          <LinkComponent href="/gift-card">{t("giftCard")}</LinkComponent>
        </p>
        <Textura select={"espiral-rosa-verde"} />
      </article>
    </footer>
  );
};
