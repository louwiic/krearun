/** Public business details and contractual text. Keep published versions immutable. */
export const LEGAL_VERSION = "2026-12-09";
export const CGV_DATE = "9 décembre 2026";
export const MEDIATOR_URL = "https://www.mediateur-consommation-smp.fr/";
export const LEGAL_DATE = "20 octobre 2026";
export const BUSINESS = {
  name: "Loïc Batonnet", tradeName: "Kréarun", status: "Entrepreneur individuel",
  address: "225 chemin Mazeau", postalCode: "97430", city: "Le Tampon", country: "La Réunion, France",
  phone: "0692 57 53 18", phoneHref: "+262692575318",
  siret: "85221187900022", email: "stdcreativ974@gmail.com",
};
export const BUSINESS_ADDRESS = `${BUSINESS.address}, ${BUSINESS.postalCode} ${BUSINESS.city}, ${BUSINESS.country}`;
export const LEGAL_SECTIONS = [
  { title: "1. Vendeur et champ d’application", paragraphs: [
    `Les présentes conditions générales de vente encadrent les achats des consommateurs sur krearun.re auprès de ${BUSINESS.name}, ${BUSINESS.status.toLowerCase()}, sous le nom commercial ${BUSINESS.tradeName}. SIRET : ${BUSINESS.siret}. Adresse : ${BUSINESS_ADDRESS}. Contact : ${BUSINESS.email} · téléphone : ${BUSINESS.phone}.`,
    "La version applicable est celle présentée au moment de la commande. Le client peut consulter, enregistrer et imprimer ces conditions avant son achat. Elles sont également reproduites dans l’e-mail de confirmation de commande.",
  ] },
  { title: "2. Produits et personnalisation", paragraphs: [
    "Les caractéristiques essentielles, les options, le prix et la disponibilité sont présentés sur chaque fiche produit. Les photos illustrent les modèles ; lorsqu’un visuel est un exemple de personnalisation, cela est indiqué. De légères variations de teinte ou de finition ne peuvent pas remettre en cause les caractéristiques convenues ni les garanties légales.",
    "Pour un produit personnalisé, le client vérifie les textes, prénoms, couleurs et options saisis avant de payer. Une modification est possible uniquement après accord de l’atelier, selon l’avancement de la fabrication. Le client doit disposer des droits nécessaires sur les logos et fichiers qu’il transmet. Une demande nécessitant validation ne donne lieu à paiement qu’après proposition acceptée par le client.",
  ] },
  { title: "3. Prix, livraison et paiement", paragraphs: [
    "Les prix sont exprimés en euros et correspondent au prix total dû pour le produit, taxes applicables comprises. Les frais de livraison et les éventuelles remises sont détaillés avant le paiement. Aucun supplément non accepté n’est facturé. Le tarif applicable est celui confirmé lors de la commande.",
    "Le paiement est réalisé par les moyens proposés sur la page sécurisée de Stripe. Kréarun ne conserve pas les numéros complets de carte bancaire. La confirmation finale du paiement oblige le client à payer le montant récapitulé. La commande est confirmée par e-mail après paiement accepté.",
  ] },
  { title: "4. Commande et preuve du contrat", paragraphs: [
    "Le client choisit les articles et leurs options, consulte son panier, vérifie le prix total et peut corriger les erreurs de saisie avant de passer au paiement. Il prend connaissance des CGV et les accepte avant la confirmation finale. Le récapitulatif, les informations de livraison et les conditions applicables sont adressés par e-mail, sur un support que le client peut conserver.",
    "Les données de commande et de paiement sont conservées pour exécuter le contrat et respecter les obligations légales d’archivage. Pour obtenir une copie des informations relatives à sa commande, le client peut contacter le vendeur. Les droits du consommateur concernant les contrats électroniques et leur archivage restent applicables.",
  ] },
  { title: "5. Fabrication, livraison et retrait", paragraphs: [
    "Les destinations proposées à la commande sont La Réunion et la France métropolitaine. Les modes, coûts et possibilités de retrait disponibles sont indiqués avant le paiement. Pour toute autre destination, une proposition spécifique doit être convenue avant la commande.",
    "Sauf délai différent indiqué sur une fiche ou un devis accepté, la préparation nécessite 2 à 4 jours ouvrés après paiement, puis l’acheminement suivi est estimé à 4 à 8 jours ouvrés après expédition. La commande est donc prévue sous 6 à 12 jours ouvrés au total. Une précommande ou une création nécessitant un délai particulier fait l’objet d’une information spécifique avant l’achat. En retrait, le client est informé de la disponibilité et convient d’un créneau avant de se déplacer.",
    "En cas de dépassement du délai convenu, le consommateur dispose des droits prévus aux articles L. 216-1 et suivants du Code de la consommation, notamment la possibilité de résoudre le contrat dans les conditions légales et d’être remboursé sous 14 jours après sa résolution. Le risque de perte ou d’endommagement est transféré à la prise de possession physique du bien par le client ou le tiers qu’il désigne, sauf exception légale lorsqu’il choisit lui-même un autre transporteur.",
  ] },
  { title: "6. Droit de rétractation : articles non personnalisés", paragraphs: [
    "Pour un bien ne relevant pas d’une exception légale, le consommateur dispose de 14 jours à compter de sa réception pour notifier sa décision de se rétracter, sans avoir à la justifier. Si plusieurs biens d’une même commande sont livrés séparément, le délai court à compter de la réception du dernier bien. Les règles légales de calcul et de prolongation du délai s’appliquent.",
    `La décision peut être envoyée via la page « Renoncer au contrat ici », par e-mail à ${BUSINESS.email}, ou par courrier à ${BUSINESS.name}, ${BUSINESS_ADDRESS}. Le formulaire type reproduit ci-dessous peut être utilisé ; toute déclaration dénuée d’ambiguïté est également acceptée. Un numéro de commande facilite le traitement mais n’est pas une condition pour exercer ce droit. Une déclaration en ligne donne lieu à un accusé de réception indiquant son contenu, la date et l’heure de son envoi.`,
    `Le consommateur renvoie les biens à ${BUSINESS.name}, ${BUSINESS_ADDRESS}, sans retard excessif et au plus tard 14 jours après avoir communiqué sa décision. Les frais directs de retour sont à sa charge. Un retour au titre d’une erreur du vendeur ou d’une garantie légale ne relève pas de ces frais de rétractation.`,
    "Les articles doivent être protégés pour le transport et accompagnés des accessoires reçus. L’emballage d’origine est recommandé, sans être obligatoire. La responsabilité du consommateur ne peut être engagée que pour la dépréciation résultant de manipulations autres que celles nécessaires pour établir la nature, les caractéristiques et le bon fonctionnement du bien.",
    "Le remboursement comprend les sommes versées et les frais de livraison initiaux correspondant au mode standard proposé ; le surcoût d’un mode plus onéreux choisi par le client n’est pas remboursé. Il intervient sans frais, par le même moyen de paiement, sauf accord exprès pour un autre moyen, au plus tard 14 jours après notification. Le vendeur peut le différer jusqu’à récupération du bien ou réception d’une preuve de son expédition, la date retenue étant celle du premier de ces faits, sauf s’il propose de récupérer lui-même le bien.",
  ] },
  { title: "7. Exception pour les biens personnalisés", paragraphs: [
    "Selon l’article L. 221-28, 3° du Code de la consommation, le droit de rétractation ne s’applique pas aux biens confectionnés selon les spécifications du consommateur ou nettement personnalisés, par exemple avec son prénom, son texte ou son logo. Cette exception est signalée avant le paiement des produits concernés.",
    "La fabrication après commande ne supprime pas, à elle seule, le droit de rétractation d’un article standard. Le simple choix parmi des options standards, notamment des couleurs proposées au catalogue, n’est pas présenté comme excluant automatiquement ce droit. L’exception de rétractation ne supprime jamais les garanties légales, y compris pour un produit personnalisé.",
  ] },
  { title: "8. Garanties légales et service après-vente", paragraphs: [
    `Le vendeur répond des défauts de conformité et des vices cachés dans les conditions prévues par la loi. Pour demander leur mise en œuvre, écrivez à ${BUSINESS.email} ou à l’adresse du vendeur en décrivant le problème et en indiquant, si possible, la commande concernée. Des photos peuvent faciliter le diagnostic, sans être imposées si elles ne sont pas possibles ou pertinentes. L’encadré légal ci-dessous précise les droits du consommateur.`,
  ] },
  { title: "9. Utilisation et sécurité", paragraphs: [
    "Respectez la destination et les consignes propres à chaque produit. Les objets décoratifs ne sont pas des jouets. Les pièces fabriquées en PLA sont sensibles à la chaleur : éviter flammes, lave-vaisselle, eau chaude et exposition prolongée au soleil derrière une vitre. Pour les lampes, utilisez l’alimentation et les accessoires prévus et respectez la notice. Ces recommandations ne limitent pas les garanties légales ni la responsabilité du vendeur lorsqu’elle est engagée.",
  ] },
  { title: "10. Données personnelles", paragraphs: [
    "Les données nécessaires à la vente servent à préparer la commande, au paiement, à la livraison, au suivi et au service après-vente. Les informations détaillées sur les finalités, bases légales, destinataires, conservations et droits figurent dans la politique de confidentialité. L’inscription aux communications commerciales reste facultative et distincte de l’acceptation de la vente.",
  ] },
  { title: "11. Réclamations, médiation et droit applicable", paragraphs: [
    `Pour une réclamation, le client peut écrire à ${BUSINESS.email} ou à ${BUSINESS_ADDRESS}. L’atelier vise une réponse sous 48 heures ouvrées. Cette démarche ne suspend ni ne réduit les droits et délais légaux du consommateur.`,
    "Si sa réclamation écrite auprès de Kréarun reste sans solution, le consommateur peut saisir gratuitement la Société de la Médiation Professionnelle dans un délai d’un an à compter de cette réclamation.",
    `La demande peut être déposée en ligne sur ${MEDIATOR_URL} ou adressée par courrier à Médiation Professionnelle – Médiateurs Associés, rue Marc Sangnier, 33130 Bègles, France.`,
    "Le consommateur conserve la possibilité de saisir la juridiction compétente. Les présentes conditions sont soumises au droit français, sans priver le consommateur des dispositions impératives qui lui sont applicables.",
  ] },
];
// Encadré A, annexe à l’article D. 211-2 du Code de la consommation (biens).
export const GUARANTEE_PARAGRAPHS = [
  "Le consommateur dispose d’un délai de deux ans à compter de la délivrance du bien pour obtenir la mise en œuvre de la garantie légale de conformité en cas d’apparition d’un défaut de conformité. Durant ce délai, le consommateur n’est tenu d’établir que l’existence du défaut de conformité et non la date d’apparition de celui-ci.",
  "Lorsque le contrat de vente du bien prévoit la fourniture d’un contenu numérique ou d’un service numérique de manière continue pendant une durée supérieure à deux ans, la garantie légale est applicable à ce contenu numérique ou ce service numérique tout au long de la période de fourniture prévue. Durant ce délai, le consommateur n’est tenu d’établir que l’existence du défaut de conformité affectant le contenu numérique ou le service numérique et non la date d’apparition de celui-ci.",
  "La garantie légale de conformité emporte obligation pour le professionnel, le cas échéant, de fournir toutes les mises à jour nécessaires au maintien de la conformité du bien.",
  "La garantie légale de conformité donne au consommateur droit à la réparation ou au remplacement du bien dans un délai de trente jours suivant sa demande, sans frais et sans inconvénient majeur pour lui.",
  "Si le bien est réparé dans le cadre de la garantie légale de conformité, le consommateur bénéficie d’une extension de six mois de la garantie initiale.",
  "Si le consommateur demande la réparation du bien, mais que le vendeur impose le remplacement, la garantie légale de conformité est renouvelée pour une période de deux ans à compter de la date de remplacement du bien.",
  "Le consommateur peut obtenir une réduction du prix d’achat en conservant le bien ou mettre fin au contrat en se faisant rembourser intégralement contre restitution du bien, si :\n1° Le professionnel refuse de réparer ou de remplacer le bien ;\n2° La réparation ou le remplacement du bien intervient après un délai de trente jours ;\n3° La réparation ou le remplacement du bien occasionne un inconvénient majeur pour le consommateur, notamment lorsque le consommateur supporte définitivement les frais de reprise ou d’enlèvement du bien non conforme, ou s’il supporte les frais d’installation du bien réparé ou de remplacement ;\n4° La non-conformité du bien persiste en dépit de la tentative de mise en conformité du vendeur restée infructueuse.",
  "Le consommateur a également droit à une réduction du prix du bien ou à la résolution du contrat lorsque le défaut de conformité est si grave qu’il justifie que la réduction du prix ou la résolution du contrat soit immédiate. Le consommateur n’est alors pas tenu de demander la réparation ou le remplacement du bien au préalable.",
  "Le consommateur n’a pas droit à la résolution de la vente si le défaut de conformité est mineur.",
  "Toute période d’immobilisation du bien en vue de sa réparation ou de son remplacement suspend la garantie qui restait à courir jusqu’à la délivrance du bien remis en état.",
  "Les droits mentionnés ci-dessus résultent de l’application des articles L. 217-1 à L. 217-32 du code de la consommation.",
  "Le vendeur qui fait obstacle de mauvaise foi à la mise en œuvre de la garantie légale de conformité encourt une amende civile d’un montant maximal de 300 000 euros, qui peut être porté jusqu’à 10 % du chiffre d’affaires moyen annuel (article L. 241-5 du code de la consommation).",
  "Le consommateur bénéficie également de la garantie légale des vices cachés en application des articles 1641 à 1649 du code civil, pendant une durée de deux ans à compter de la découverte du défaut. Cette garantie donne droit à une réduction de prix si le bien est conservé ou à un remboursement intégral contre restitution du bien.",
];
export const WITHDRAWAL_TEMPLATE = `À l’attention de ${BUSINESS.name} — ${BUSINESS.tradeName}\n${BUSINESS_ADDRESS}\nE-mail : ${BUSINESS.email}\n\nJe/nous (*) vous notifie/notifions (*) par la présente ma/notre (*) rétractation du contrat portant sur la vente du bien (*) / pour la prestation de services (*) ci-dessous :\n\nBien(s) / service(s) concerné(s) :\nCommandé le (*) / reçu le (*) :\nNom du (des) consommateur(s) :\nAdresse du (des) consommateur(s) :\nSignature du (des) consommateur(s) (uniquement en cas de notification du présent formulaire sur papier) :\nDate :\n\n(*) Rayez la mention inutile.`;
