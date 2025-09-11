import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";


export default async function  Home() {

  const session = await getServerSession();
  //this just means thAT THEY are logged in   
  if (session?.user) {
    redirect("/dashboard");
  }
  return (
    <div className="min-h-screen flex flex-col justify-center items-center">
      <h1 className="text-9xl font-bold">
        Quizzo
      </h1>
      <p>Your AI powered Quiz Maker!</p>

    </div>
  
  );
}
