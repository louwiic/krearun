"use client";
import {useRouter} from "next/navigation";
import {useCart} from "@/components/cart/CartContext";
import {miniatureCartItem, MINIATURE_PRICE_LABEL} from "@/lib/miniature-product";

export default function PayButton({id,model}:{id:string;model:string}) {
  const {addItem,closeCart,hydrated}=useCart();
  const router=useRouter();
  return <button disabled={!hydrated} className="mt-5 rounded-full bg-ink px-5 py-3 font-bold text-white" onClick={()=>{
    addItem(miniatureCartItem(id,model),1); closeCart(); router.push("/panier");
  }}>Commander et payer · {MINIATURE_PRICE_LABEL}</button>;
}
