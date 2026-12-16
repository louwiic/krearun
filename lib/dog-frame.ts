export const frameShapes: Record<string, string> = {
  crown_heart: "Cœur couronné", heart_window: "Fenêtre en cœur", rococo_heart: "Cœur rococo",
  star: "Étoile baroque", shell: "Coquille classique", vine_portrait: "Vigne (portrait)",
  vine_landscape: "Vigne (paysage)", strawberry: "Jardin de fraises", royal_scroll: "Volutes royales",
  feather_wreath: "Couronne de plumes", quatrefoil: "Quadrilobe",
};
export const framePalettes: Record<string, Record<string, string>> = {
  "PLA Basic": {"Blanc jade":"#ffffff", Noir:"#000000","Gris clair":"#d1d3d5",Gris:"#8e9089",Rouge:"#c12e1f","Rose vif":"#f5547c",Orange:"#ff6a13",Jaune:"#f4ee2a",Or:"#e4bd68",Vert:"#00ae42",Turquoise:"#00b1b7","Bleu cobalt":"#0056b8",Violet:"#5e43b7",Beige:"#f7e6de",Brun:"#9d432c"},
  "PLA Mat": {Ivoire:"#ffffff",Os:"#cbc6b8",Sable:"#e8dbb7",Latte:"#d3b7a7",Caramel:"#ae835b","Rose sakura":"#e8afcf",Lilas:"#ae96d4","Bleu glacier":"#a3d8e1","Vert pomme":"#c2e189",Citron:"#f7d959",Mandarine:"#f99963",Terracotta:"#b15533",Cendre:"#9b9ea0",Charbon:"#000000"},
  "PLA Silk+": {Blanc:"#f6efe3",Champagne:"#f3cfb2","Bleu ciel":"#a8c6ee","Rouge bonbon":"#d02727","Vert bonbon":"#018814"},
  "PLA Glow": {Vert:"#a1ffac",Rose:"#f17b8f",Orange:"#ff9d5b",Jaune:"#f8ff80"},
  "PLA Translucide": {"Rose cerise":"#f5b6cd","Jaune doux":"#f5dbab",Violet:"#8344b0",Bleu:"#0047bb"},
};
export const backgroundMaterials = ["PLA Basic", "PLA Mat"];
export const framePhotoLimit = 5 * 1024 * 1024;
