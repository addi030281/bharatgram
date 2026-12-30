import { useEffect, useState } from "react";
import {
  ActivityIndicator, Alert, FlatList, Image, KeyboardAvoidingView, Platform,
  SafeAreaView, ScrollView, StatusBar, StyleSheet, Text, TextInput,
  TouchableOpacity, View, Modal
} from "react-native";
import * as ImagePicker from "expo-image-picker";
import { StatusBar as ExpoStatusBar } from "expo-status-bar";
import { supabase } from "./src/lib/supabase";

const C={orange:"#F28C28",green:"#138A45",navy:"#17345C",ink:"#17243A",muted:"#6B7280",line:"#E9E4DC",paper:"#FFFDF8",white:"#FFFFFF",red:"#C9433D"};
const OFFICIAL_ID="438a3ca2-8c7a-4fc0-bf5f-4cee61f283d2";
type Tab="Home"|"Reels"|"Search"|"Create"|"Notifications"|"Profile";
type Asset=ImagePicker.ImagePickerAsset;
type Post={id:string;user_id:string;post_type:string;content:string|null;created_at:string;author:any;media:any[];likes:number;dislikes:number;comments:number;liked:boolean;disliked:boolean;saved:boolean;reposted:boolean};

export default function App(){
 const [session,setSession]=useState<any>(null),[boot,setBoot]=useState(true);
 const [mode,setMode]=useState<"login"|"signup">("login"),[busy,setBusy]=useState(false),[error,setError]=useState(""),[message,setMessage]=useState("");
 const [email,setEmail]=useState(""),[password,setPassword]=useState(""),[name,setName]=useState(""),[username,setUsername]=useState(""),[mobile,setMobile]=useState(""),[dob,setDob]=useState("");
 const [tab,setTab]=useState<Tab>("Home"),[posts,setPosts]=useState<Post[]>([]),[loading,setLoading]=useState(false),[profile,setProfile]=useState<any>(null);
 const [caption,setCaption]=useState(""),[assets,setAssets]=useState<Asset[]>([]),[kind,setKind]=useState<"Post"|"Reel">("Post"),[publishing,setPublishing]=useState(false);
 const [search,setSearch]=useState(""),[people,setPeople]=useState<any[]>([]),[notifications,setNotifications]=useState<any[]>([]);
 const [commentPost,setCommentPost]=useState<Post|null>(null),[comments,setComments]=useState<any[]>([]),[commentText,setCommentText]=useState("");
 const [onboarding,setOnboarding]=useState(false);

 useEffect(()=>{if(!supabase){setBoot(false);return;}supabase.auth.getSession().then(({data})=>{setSession(data.session);setBoot(false);});const {data:{subscription}}=supabase.auth.onAuthStateChange((_e,s)=>setSession(s));return()=>subscription.unsubscribe();},[]);
 useEffect(()=>{if(session?.user?.id){void loadProfile();void loadFeed();void checkOnboarding();}else{setPosts([]);setProfile(null);}},[session?.user?.id]);

 async function checkOnboarding(){if(!supabase||!session?.user?.id||session.user.id===OFFICIAL_ID)return;const {data,error}=await supabase.from("onboarding_completions").select("user_id").eq("user_id",session.user.id).maybeSingle();if(!error&&!data)setOnboarding(true);}
 async function loadProfile(){if(!supabase||!session?.user?.id)return;const {data}=await supabase.from("profiles").select("id,full_name,username,email,bio,website,avatar_url").eq("id",session.user.id).maybeSingle();setProfile(data||{id:session.user.id,full_name:session.user.user_metadata?.full_name||"BharatGram Member",username:session.user.user_metadata?.username||"member",email:session.user.email});}
 async function loadFeed(){
  if(!supabase||!session?.user?.id)return;setLoading(true);
  try{
   const {data:rows,error:e}=await supabase.from("posts").select("id,user_id,post_type,content,created_at").in("post_type",["text","photo","carousel","video","reel"]).order("created_at",{ascending:false}).limit(40);if(e)throw e;
   const ids=(rows||[]).map(x=>x.id),authorIds=[...new Set((rows||[]).map(x=>x.user_id))];if(!ids.length){setPosts([]);return;}
   const [a,m,l,d,c,s,r]=await Promise.all([
    supabase.from("profiles").select("id,username,full_name,avatar_url").in("id",authorIds),
    supabase.from("post_media").select("id,post_id,media_type,storage_path,position").in("post_id",ids).order("position"),
    supabase.from("post_likes").select("post_id,user_id").in("post_id",ids),
    supabase.from("post_dislikes").select("post_id,user_id").in("post_id",ids),
    supabase.from("comments").select("post_id").in("post_id",ids),
    supabase.from("saved_posts").select("post_id").eq("user_id",session.user.id).in("post_id",ids),
    supabase.from("reposts").select("post_id,user_id").in("post_id",ids)
   ]);
   const authors=new Map((a.data||[]).map(x=>[x.id,x])),mediaMap=new Map<string,any[]>();
   await Promise.all((m.data||[]).map(async x=>{const {data}=await supabase!.storage.from("posts").createSignedUrl(x.storage_path,3600);if(data?.signedUrl){const arr=mediaMap.get(x.post_id)||[];arr.push({id:x.id,media_type:x.media_type,url:data.signedUrl});mediaMap.set(x.post_id,arr);}}));
   setPosts((rows||[]).map(p=>{const likes=(l.data||[]).filter(x=>x.post_id===p.id),dislikes=(d.data||[]).filter(x=>x.post_id===p.id);return {...p,author:authors.get(p.user_id)||{username:"member",full_name:"BharatGram member"},media:mediaMap.get(p.id)||[],likes:likes.length,dislikes:dislikes.length,comments:(c.data||[]).filter(x=>x.post_id===p.id).length,liked:likes.some(x=>x.user_id===session.user.id),disliked:dislikes.some(x=>x.user_id===session.user.id),saved:(s.data||[]).some(x=>x.post_id===p.id),reposted:(r.data||[]).some(x=>x.post_id===p.id&&x.user_id===session.user.id)} as Post;}));
  }catch(e:any){Alert.alert("Feed could not load",e.message||"Please try again.");}finally{setLoading(false);}
 }
 async function signIn(){if(!supabase)return;setBusy(true);setError("");setMessage("");const {data,error:e}=await supabase.auth.signInWithPassword({email:email.trim(),password});if(e)setError(e.message);else if(data.user&&data.user.id!==OFFICIAL_ID){const {data:done,error:ce}=await supabase.from("onboarding_completions").select("user_id").eq("user_id",data.user.id).maybeSingle();if(ce){await supabase.auth.signOut();setError("Unable to verify account setup.");}else if(!done)setOnboarding(true);}setBusy(false);}
 async function signUp(){if(!supabase)return;const u=username.trim().toLowerCase();if(!/^[a-z0-9_]{3,20}$/.test(u)){setError("Username must be 3–20 characters: letters, numbers or underscores.");return;}if(!/^[0-9+\-\s()]{10,15}$/.test(mobile.trim())){setError("Enter a valid mobile number.");return;}if(password.length<8){setError("Password must be at least 8 characters.");return;}setBusy(true);setError("");setMessage("");const {data:available,error:ce}=await supabase.rpc("is_username_available",{check_username:u});if(ce||!available){setError(ce?"Unable to check username availability.":"That username is already taken.");setBusy(false);return;}const {data,error:e}=await supabase.auth.signUp({email:email.trim(),password,options:{data:{full_name:name.trim(),username:u,mobile_number:mobile.trim(),date_of_birth:dob||""}}});setBusy(false);if(e)setError(e.message);else if(data.session)setMessage("Account created. Welcome to BharatGram!");else{setMessage("Check your email and tap the verification link, then return to log in.");setMode("login");}}
 async function completeOnboarding(){if(!supabase||!session?.user?.id)return;const {error:e}=await supabase.from("follows").upsert({follower_id:session.user.id,following_id:OFFICIAL_ID},{onConflict:"follower_id,following_id",ignoreDuplicates:true});if(e&&!e.message.toLowerCase().includes("duplicate")){Alert.alert("Could not follow",e.message);return;}const {error:ce}=await supabase.from("onboarding_completions").upsert({user_id:session.user.id,official_follow_completed_at:new Date().toISOString()},{onConflict:"user_id"});if(ce){Alert.alert("Setup incomplete",ce.message);return;}setOnboarding(false);void loadFeed();}
 async function pickMedia(camera=false){const perm=camera?await ImagePicker.requestCameraPermissionsAsync():await ImagePicker.requestMediaLibraryPermissionsAsync();if(!perm.granted){Alert.alert("Permission needed","Please allow camera or photo library access.");return;}const options={mediaTypes:ImagePicker.MediaTypeOptions.All,allowsMultipleSelection:!camera,selectionLimit:10,quality:0.85,videoMaxDuration:90};const result=camera?await ImagePicker.launchCameraAsync(options):await ImagePicker.launchImageLibraryAsync(options);if(!result.canceled){setAssets(camera?[result.assets[0]]:result.assets);setTab("Create");}}
 async function publish(){if(!supabase||!session?.user?.id)return;if(!caption.trim()&&!assets.length){Alert.alert("Add something first","Write a caption or choose media.");return;}if(kind==="Reel"&&assets[0]?.type!=="video"){Alert.alert("Choose a video","A Reel needs a video clip.");return;}setPublishing(true);try{const type=!assets.length?"text":kind==="Reel"?"reel":assets[0].type==="video"?"video":assets.length>1?"carousel":"photo";const {data:post,error:e}=await supabase.from("posts").insert({user_id:session.user.id,post_type:type,content:caption.trim()||null}).select("id").single();if(e)throw e;for(let i=0;i<assets.length;i++){const a=assets[i],ext=(a.fileName?.split(".").pop()||(a.type==="video"?"mp4":"jpg")).replace(/[^a-zA-Z0-9]/g,""),path=session.user.id+"/"+Date.now()+"-"+i+"."+ext,blob=await fetch(a.uri).then(x=>x.blob());const {error:ue}=await supabase.storage.from("posts").upload(path,blob,{contentType:a.mimeType||(a.type==="video"?"video/mp4":"image/jpeg")});if(ue)throw ue;const {error:me}=await supabase.from("post_media").insert({post_id:post.id,media_type:a.type==="video"?"video":"photo",storage_path:path,position:i});if(me)throw me;}setCaption("");setAssets([]);setKind("Post");setTab("Home");await loadFeed();Alert.alert("Published","Your post is now on BharatGram.");}catch(e:any){Alert.alert("Could not publish",e.message||"Please try again.");}finally{setPublishing(false);}}
 async function action(post:Post,type:"like"|"dislike"|"save"|"repost"){if(!supabase||!session?.user?.id)return;const table=type==="like"?"post_likes":type==="dislike"?"post_dislikes":type==="save"?"saved_posts":"reposts",active=type==="like"?post.liked:type==="dislike"?post.disliked:type==="save"?post.saved:post.reposted,payload={post_id:post.id,user_id:session.user.id};const {error:e}=active?await supabase.from(table).delete().match(payload):await supabase.from(table).insert(payload);if(e){Alert.alert("Action failed",e.message);return;}if(type==="like"&&!active&&post.disliked)await supabase.from("post_dislikes").delete().match(payload);if(type==="dislike"&&!active&&post.liked)await supabase.from("post_likes").delete().match(payload);void loadFeed();}
 async function openComments(post:Post){if(!supabase)return;setCommentPost(post);const {data}=await supabase.from("comments").select("id,user_id,content,created_at").eq("post_id",post.id).order("created_at").limit(50);const ids=[...new Set((data||[]).map(x=>x.user_id))],{data:authors}=ids.length?await supabase.from("profiles").select("id,username").in("id",ids):{data:[] as any[]},map=new Map((authors||[]).map(x=>[x.id,x.username]));setComments((data||[]).map(x=>({...x,username:map.get(x.user_id)||"member"})));}
 async function sendComment(){if(!supabase||!session?.user?.id||!commentPost||!commentText.trim())return;const {error:e}=await supabase.from("comments").insert({post_id:commentPost.id,user_id:session.user.id,content:commentText.trim()});if(e){Alert.alert("Comment failed",e.message);return;}setCommentText("");await openComments(commentPost);void loadFeed();}
 async function loadNotifications(){if(!supabase||!session?.user?.id)return;const {data}=await supabase.from("notifications").select("id,actor_id,type,entity_type,is_read,created_at").eq("recipient_id",session.user.id).order("created_at",{ascending:false}).limit(50);const ids=[...new Set((data||[]).map(x=>x.actor_id).filter(Boolean))],{data:authors}=ids.length?await supabase.from("profiles").select("id,username").in("id",ids):{data:[] as any[]},map=new Map((authors||[]).map(x=>[x.id,x.username]));setNotifications((data||[]).map(x=>({...x,actor:map.get(x.actor_id)||"BharatGram"})));}
 async function searchPeople(){if(!supabase||!search.trim())return;const {data,error:e}=await supabase.from("profiles").select("id,username,full_name,avatar_url,bio").ilike("username","%"+search.trim().replace(/^@/,"")+"%").limit(25);if(e)Alert.alert("Search failed",e.message);else setPeople(data||[]);}
 async function follow(id:string){if(!supabase||!session?.user?.id)return;const {error:e}=await supabase.from("follows").upsert({follower_id:session.user.id,following_id:id},{onConflict:"follower_id,following_id",ignoreDuplicates:true});if(e)Alert.alert("Follow failed",e.message);else Alert.alert("Following","You are now following this account.");}

 if(boot)return <Center><ActivityIndicator color={C.green}/><Text style={st.muted}>Opening BharatGram…</Text></Center>;
 if(!supabase)return <Center><Brand/><Text style={st.heading}>App setup needed</Text><Text style={st.muted}>Supabase app credentials are missing from this build.</Text></Center>;
 if(!session)return <Auth mode={mode} setMode={setMode} busy={busy} error={error} message={message} email={email} setEmail={setEmail} password={password} setPassword={setPassword} name={name} setName={setName} username={username} setUsername={setUsername} mobile={mobile} setMobile={setMobile} dob={dob} setDob={setDob} signIn={signIn} signUp={signUp}/>;
 if(onboarding)return <Center><Brand/><Text style={st.heading}>Welcome to BharatGram!</Text><Text style={st.muted}>Follow the official account to finish setting up your feed.</Text><Primary title="Follow and continue" onPress={completeOnboarding}/></Center>;

 return <SafeAreaView style={st.safe}><ExpoStatusBar style="dark"/><View style={st.top}><TouchableOpacity accessibilityLabel="Create a post" onPress={()=>setTab("Create")} style={st.headerAction}><Text style={st.headerPlus}>＋</Text></TouchableOpacity><Brand/><TouchableOpacity accessibilityLabel="Notifications" onPress={()=>{setTab("Notifications");void loadNotifications();}} style={st.headerAction}><Text style={st.heart}>♧</Text></TouchableOpacity></View>
 {tab==="Home"&&<View style={{flex:1}}><View style={st.stories}><TouchableOpacity onPress={()=>setTab("Create")} style={st.storyItem}><View style={st.storyRing}><Avatar name={profile?.username||"You"} uri={profile?.avatar_url} size={56}/><View style={st.storyAdd}><Text style={st.storyAddText}>＋</Text></View></View><Text style={st.storyName}>Your story</Text></TouchableOpacity><View style={st.storyHint}><Text style={st.storyHintTitle}>Moments from India</Text><Text style={st.tiny}>Stories from your community will appear here.</Text></View></View><View style={st.feedTitle}><View><Text style={st.section}>Your feed</Text><Text style={st.feedSubtitle}>Moments shared by your community</Text></View><TouchableOpacity onPress={()=>void loadFeed()} style={st.refreshButton}><Text style={st.link}>Refresh</Text></TouchableOpacity></View>{loading?<Center><ActivityIndicator color={C.green}/></Center>:<FlatList data={posts} keyExtractor={p=>p.id} renderItem={({item})=><PostCard post={item} action={(x:"like"|"dislike"|"save"|"repost")=>action(item,x)} comments={()=>void openComments(item)}/>} ListEmptyComponent={<Empty title="Your feed is ready" body="Follow people and share your first post to get started."/>} contentContainerStyle={{paddingBottom:18}}/>}</View>}
 {tab==="Reels"&&<FlatList data={posts.filter(p=>p.post_type==="reel"||p.post_type==="video")} keyExtractor={p=>p.id} renderItem={({item})=><PostCard post={item} action={(x:"like"|"dislike"|"save"|"repost")=>action(item,x)} comments={()=>void openComments(item)}/>} ListHeaderComponent={<View style={st.page}><Text style={st.section}>Reels</Text><Text style={st.muted}>Short videos from BharatGram creators</Text></View>} ListEmptyComponent={<Empty title="No Reels yet" body="Videos shared by creators will appear here."/>} contentContainerStyle={{paddingBottom:18}}/>}\n {tab==="Create"&&<ScrollView contentContainerStyle={st.page}><Text style={st.section}>Create on BharatGram</Text><View style={st.segment}><TouchableOpacity onPress={()=>setKind("Post")} style={[st.segmentItem,kind==="Post"&&st.segmentOn]}><Text style={kind==="Post"?st.segmentTextOn:st.segmentText}>Post</Text></TouchableOpacity><TouchableOpacity onPress={()=>setKind("Reel")} style={[st.segmentItem,kind==="Reel"&&st.segmentOn]}><Text style={kind==="Reel"?st.segmentTextOn:st.segmentText}>Reel</Text></TouchableOpacity></View><TextInput value={caption} onChangeText={setCaption} multiline placeholder="Write a caption…" style={st.caption}/><View style={st.row}><Secondary title="Camera" onPress={()=>pickMedia(true)}/><Secondary title="Gallery" onPress={()=>pickMedia(false)}/></View>{assets.map((a,i)=><View key={a.assetId||a.uri} style={st.selected}><Image source={{uri:a.uri}} style={st.thumb}/><Text style={{flex:1,color:C.ink}} numberOfLines={1}>{a.fileName||("Selected media "+(i+1))}</Text><TouchableOpacity onPress={()=>setAssets(v=>v.filter((_,n)=>n!==i))}><Text style={{color:C.red,fontWeight:"800"}}>Remove</Text></TouchableOpacity></View>)}<Primary title={publishing?"Publishing…":"Share"} disabled={publishing} onPress={publish}/><Text style={st.muted}>This test build supports text, photo, video, carousel and single-video Reel publishing.</Text></ScrollView>}
 {tab==="Search"&&<ScrollView contentContainerStyle={st.page}><Text style={st.section}>Discover people</Text><View style={st.row}><TextInput value={search} onChangeText={setSearch} placeholder="Search usernames" autoCapitalize="none" style={[st.input,{flex:1}]}/><Primary title="Search" onPress={searchPeople}/></View>{people.map(p=><View key={p.id} style={st.person}><Avatar name={p.username} uri={p.avatar_url}/><View style={{flex:1}}><Text style={st.personName}>@{p.username}</Text><Text style={st.muted}>{p.full_name}</Text></View><Secondary title="Follow" onPress={()=>follow(p.id)}/></View>)}</ScrollView>}
 {tab==="Notifications"&&<ScrollView contentContainerStyle={st.page}><Text style={st.section}>Notifications</Text>{notifications.length?notifications.map(n=><View key={n.id} style={st.notification}><Text style={st.body}><Text style={{fontWeight:"900"}}>@{n.actor}</Text> {n.type.replace("_"," ")} your {n.entity_type||"account"}.</Text><Text style={st.tiny}>{new Date(n.created_at).toLocaleString()}</Text></View>):<Empty title="You're all caught up" body="Follows, likes, comments and reposts will appear here."/>}</ScrollView>}
 {tab==="Profile"&&<ScrollView contentContainerStyle={st.page}><View style={st.person}><Avatar name={profile?.username} uri={profile?.avatar_url} size={72}/><View style={{flex:1}}><Text style={st.profileName}>{profile?.full_name||"BharatGram Member"}</Text><Text style={st.muted}>@{profile?.username||"member"}</Text></View></View><Text style={st.body}>{profile?.bio||"Welcome to my BharatGram profile."}</Text><View style={st.stats}><Text style={st.body}>Posts  {posts.filter(p=>p.user_id===session.user.id).length}</Text><Text style={st.body}>Followers  —</Text><Text style={st.body}>Following  —</Text></View><Text style={st.section}>Your posts</Text>{posts.filter(p=>p.user_id===session.user.id).map(p=><PostCard key={p.id} post={p} action={(x:"like"|"dislike"|"save"|"repost")=>action(p,x)} comments={()=>void openComments(p)}/>)}<Secondary title="Log out" onPress={()=>Alert.alert("Log out?","You can sign in again anytime.",[{text:"Cancel",style:"cancel"},{text:"Log out",style:"destructive",onPress:()=>{void supabase?.auth.signOut();}}])}/></ScrollView>}
 <View style={st.bottom}>{(["Home","Reels","Search","Notifications","Profile"] as Tab[]).map((t,i)=><TouchableOpacity key={t} accessibilityLabel={t} style={st.nav} onPress={()=>{setTab(t);if(t==="Notifications")void loadNotifications();}}><Text style={[st.navIcon,tab===t&&st.active]}>{["⌂","▣","⌕","♡","◉"][i]}</Text><Text style={[st.navLabel,tab===t&&st.active]}>{t}</Text></TouchableOpacity>)}</View>
 <Modal visible={!!commentPost} transparent animationType="slide" onRequestClose={()=>setCommentPost(null)}><View style={st.shade}><View style={st.sheet}><View style={st.row}><Text style={st.section}>Comments</Text><TouchableOpacity onPress={()=>setCommentPost(null)}><Text style={st.link}>Close</Text></TouchableOpacity></View><ScrollView style={{maxHeight:320}}>{comments.map(c=><Text key={c.id} style={st.comment}><Text style={{fontWeight:"900"}}>@{c.username} </Text>{c.content}</Text>)}</ScrollView><View style={st.row}><TextInput value={commentText} onChangeText={setCommentText} placeholder="Add a comment…" style={[st.input,{flex:1}]}/><Primary title="Send" onPress={sendComment}/></View></View></View></Modal>
 </SafeAreaView>;
}

function Center({children}:any){return <SafeAreaView style={[st.safe,{justifyContent:"center",alignItems:"center",padding:26,gap:14}]}>{children}</SafeAreaView>}
function Brand(){return <View style={st.brandRow}><View style={st.logo}><Text style={st.logoMark}>◉</Text></View><Text style={st.brand}><Text style={{color:C.orange}}>Bharat</Text><Text style={{color:C.green}}>Gram</Text></Text></View>}
function Primary({title,onPress,disabled=false}:any){return <TouchableOpacity disabled={disabled} onPress={onPress} style={[st.primary,disabled&&{opacity:.5}]}><Text style={st.primaryText}>{title}</Text></TouchableOpacity>}
function Secondary({title,onPress}:any){return <TouchableOpacity onPress={onPress} style={st.secondary}><Text style={st.secondaryText}>{title}</Text></TouchableOpacity>}
function Avatar({name,uri,size=42}:any){return uri?<Image source={{uri}} style={{width:size,height:size,borderRadius:size/2,backgroundColor:"#eee"}}/>:<View style={[st.avatar,{width:size,height:size,borderRadius:size/2}]}><Text style={st.avatarText}>{String(name||"B").slice(0,1).toUpperCase()}</Text></View>}
function Empty({title,body}:any){return <View style={st.empty}><Text style={st.heading}>{title}</Text><Text style={st.muted}>{body}</Text></View>}
function Auth(p:any){return <SafeAreaView style={st.safe}><ExpoStatusBar style="dark"/><KeyboardAvoidingView style={{flex:1}} behavior={Platform.OS==="ios"?"padding":undefined}><ScrollView contentContainerStyle={st.auth}><Brand/><Text style={st.heading}>{p.mode==="login"?"Welcome back!":"Join BharatGram"}</Text><Text style={st.muted}>Create · Share · Connect · Earn</Text>{p.mode==="signup"&&<><Field label="Full name" value={p.name} onChangeText={p.setName} placeholder="Your full name"/><Field label="Username" value={p.username} onChangeText={p.setUsername} placeholder="Choose a username" autoCapitalize="none"/><Field label="Mobile number" value={p.mobile} onChangeText={p.setMobile} placeholder="Your mobile number" keyboardType="phone-pad"/><Field label="Date of birth (optional)" value={p.dob} onChangeText={p.setDob} placeholder="YYYY-MM-DD"/></>}<Field label="Email address" value={p.email} onChangeText={p.setEmail} placeholder="you@example.com" keyboardType="email-address" autoCapitalize="none"/><Field label="Password" value={p.password} onChangeText={p.setPassword} placeholder="At least 8 characters" secureTextEntry/><Text style={st.tiny}>{p.mode==="signup"?"Email verification is required. SMS verification is not enabled yet.":""}</Text>{p.error?<Text style={st.error}>{p.error}</Text>:null}{p.message?<Text style={st.success}>{p.message}</Text>:null}<Primary title={p.busy?"Please wait…":p.mode==="login"?"Log in":"Create account"} disabled={p.busy} onPress={p.mode==="login"?p.signIn:p.signUp}/><TouchableOpacity onPress={()=>{p.setMode(p.mode==="login"?"signup":"login");}}><Text style={st.link}>{p.mode==="login"?"Don't have an account? Join BharatGram":"Already registered? Log in"}</Text></TouchableOpacity></ScrollView></KeyboardAvoidingView></SafeAreaView>}
function Field(p:any){return <View style={{width:"100%",gap:6}}><Text style={st.label}>{p.label}</Text><TextInput {...p} style={st.input} placeholderTextColor="#98A1AD"/></View>}
function PostCard({post,action,comments}:any){const media=post.media?.[0];return <View style={st.post}><View style={st.person}><Avatar name={post.author.username} uri={post.author.avatar_url}/><View style={{flex:1}}><Text style={st.personName}>@{post.author.username}</Text><Text style={st.tiny}>{new Date(post.created_at).toLocaleDateString()}</Text></View><Text style={st.tiny}>{post.post_type.toUpperCase()}</Text></View>{post.content?<Text style={st.captionText}>{post.content}</Text>:null}{media?<Image source={{uri:media.url}} resizeMode="cover" style={st.postMedia}/>:null}<View style={st.actions}><Action label={post.liked?"♥":"♡"} count={post.likes} active={post.liked} onPress={()=>action("like")}/><Action label="Dislike" count={post.dislikes} active={post.disliked} onPress={()=>action("dislike")}/><Action label="Comment" count={post.comments} onPress={comments}/><Action label="Repost" active={post.reposted} onPress={()=>action("repost")}/><Action label={post.saved?"Saved":"Save"} active={post.saved} onPress={()=>action("save")}/></View></View>}
function Action({label,count,active,onPress}:any){return <TouchableOpacity onPress={onPress} style={st.action}><Text style={[st.actionText,active&&{color:C.orange,fontWeight:"900"}]}>{label}{typeof count==="number"?" "+count:""}</Text></TouchableOpacity>}

const st=StyleSheet.create({
 safe:{flex:1,backgroundColor:"#FFFDF9"},
 auth:{flexGrow:1,justifyContent:"center",alignItems:"center",padding:24,gap:15},
 brandRow:{flexDirection:"row",alignItems:"center",gap:7,marginBottom:0},
 logo:{width:31,height:31,borderRadius:10,backgroundColor:C.orange,borderWidth:1.5,borderColor:C.green,alignItems:"center",justifyContent:"center"},
 logoMark:{fontSize:20,color:"#fff",fontWeight:"900"},
 brand:{fontSize:22,fontWeight:"900",letterSpacing:-1},
 heading:{fontSize:25,fontWeight:"900",color:C.ink,textAlign:"center"},
 muted:{fontSize:13,color:C.muted,lineHeight:20,textAlign:"center"},\n tiny:{fontSize:10,color:C.muted},
 top:{height:56,paddingHorizontal:13,flexDirection:"row",alignItems:"center",justifyContent:"space-between",backgroundColor:"rgba(255,255,255,0.96)",borderBottomWidth:1,borderColor:"#F0E9DF"},
 headerAction:{width:38,height:38,borderRadius:19,alignItems:"center",justifyContent:"center",backgroundColor:"#F8F6F1"},
 headerPlus:{fontSize:29,color:C.ink,lineHeight:32,fontWeight:"400"},
 heart:{fontSize:25,color:C.navy},
 bottom:{height:58,backgroundColor:"rgba(255,255,255,0.98)",borderTopWidth:1,borderColor:"#EEE9E1",flexDirection:"row",justifyContent:"space-around",alignItems:"center",paddingBottom:2},
 nav:{flex:1,alignItems:"center",justifyContent:"center",gap:1,height:"100%"},
 navIcon:{fontSize:24,color:"#667085",lineHeight:27},
 navLabel:{fontSize:9,color:"#667085",fontWeight:"600"},
 active:{color:C.green,fontWeight:"900"},
 stories:{height:105,flexDirection:"row",alignItems:"center",paddingHorizontal:14,gap:13,borderBottomWidth:1,borderColor:"#F0E9DF",backgroundColor:"rgba(255,255,255,0.68)"},
 storyItem:{alignItems:"center",width:68,gap:4},
 storyRing:{width:66,height:66,borderRadius:33,borderWidth:2.5,borderColor:C.orange,alignItems:"center",justifyContent:"center",padding:2,backgroundColor:"#fff"},
 storyAdd:{position:"absolute",right:-1,bottom:0,width:21,height:21,borderRadius:11,backgroundColor:C.green,borderWidth:2,borderColor:"#fff",alignItems:"center",justifyContent:"center"},
 storyAddText:{fontSize:15,color:"#fff",fontWeight:"900",lineHeight:17},
 storyName:{fontSize:10,color:C.ink,fontWeight:"600"},
 storyHint:{flex:1,justifyContent:"center",gap:3},
 storyHintTitle:{fontSize:12,fontWeight:"800",color:C.navy},
 feedTitle:{paddingHorizontal:15,paddingVertical:12,flexDirection:"row",justifyContent:"space-between",alignItems:"center"},
 section:{fontSize:18,fontWeight:"900",color:C.ink},
 feedSubtitle:{fontSize:10,color:C.muted,marginTop:2},
 refreshButton:{paddingHorizontal:12,paddingVertical:7,borderRadius:18,backgroundColor:"#EDF7EF"},
 link:{fontSize:12,fontWeight:"800",color:C.green},
 page:{padding:16,gap:14,paddingBottom:28},
 segment:{flexDirection:"row",backgroundColor:"#F0F1F3",borderRadius:13,padding:4},
 segmentItem:{flex:1,padding:11,alignItems:"center",borderRadius:10},
 segmentOn:{backgroundColor:C.white,elevation:2},
 segmentText:{color:C.muted,fontWeight:"700"},
 segmentTextOn:{color:C.green,fontWeight:"900"},
 caption:{minHeight:115,borderWidth:1,borderColor:C.line,borderRadius:15,padding:14,textAlignVertical:"top",fontSize:16,color:C.ink,backgroundColor:C.white},
 row:{flexDirection:"row",gap:8,alignItems:"center"},
 primary:{backgroundColor:C.orange,paddingHorizontal:16,paddingVertical:13,borderRadius:12,alignItems:"center",justifyContent:"center"},
 primaryText:{color:"#fff",fontWeight:"900",fontSize:13},
 secondary:{borderWidth:1,borderColor:C.green,paddingHorizontal:13,paddingVertical:12,borderRadius:12,alignItems:"center"},
 secondaryText:{color:C.green,fontWeight:"800",fontSize:12},
 selected:{flexDirection:"row",alignItems:"center",gap:9,padding:8,backgroundColor:C.white,borderRadius:12},
 thumb:{width:48,height:48,borderRadius:8},
 input:{width:"100%",borderWidth:1,borderColor:"#D9DEE5",backgroundColor:C.white,borderRadius:12,paddingHorizontal:13,paddingVertical:12,color:C.ink,fontSize:15},
 label:{fontSize:13,fontWeight:"800",color:C.ink},
 error:{color:C.red,backgroundColor:"#FFF0EF",padding:12,borderRadius:10,width:"100%"},
 success:{color:C.green,backgroundColor:"#EDF8F0",padding:12,borderRadius:10,width:"100%"},
 person:{flexDirection:"row",alignItems:"center",gap:10,paddingVertical:10},
 personName:{fontSize:14,fontWeight:"900",color:C.ink},
 notification:{paddingVertical:12,borderBottomWidth:1,borderColor:C.line},
 body:{fontSize:14,color:C.ink,lineHeight:21},
 profileName:{fontSize:20,fontWeight:"900",color:C.ink},
 stats:{flexDirection:"row",justifyContent:"space-around",padding:14,backgroundColor:C.white,borderRadius:14},
 avatar:{backgroundColor:"#EAF4EC",alignItems:"center",justifyContent:"center"},
 avatarText:{fontSize:18,fontWeight:"900",color:C.green},
 post:{backgroundColor:C.white,marginHorizontal:10,marginBottom:12,borderRadius:17,borderWidth:1,borderColor:"#EFEAE2",overflow:"hidden",shadowColor:"#243047",shadowOpacity:0.045,shadowRadius:8,shadowOffset:{width:0,height:3},elevation:1},
 captionText:{paddingHorizontal:14,paddingBottom:12,fontSize:14,color:C.ink,lineHeight:21},
 postMedia:{width:"100%",height:390,backgroundColor:"#F1F1EF"},
 actions:{flexDirection:"row",justifyContent:"space-around",alignItems:"center",paddingVertical:13,borderTopWidth:1,borderColor:"#F4F1EC"},
 action:{paddingHorizontal:3},
 actionText:{fontSize:10,color:C.ink,fontWeight:"700"},
 empty:{padding:30,alignItems:"center",gap:8},
 shade:{flex:1,justifyContent:"flex-end",backgroundColor:"rgba(0,0,0,.35)"},
 sheet:{backgroundColor:C.paper,borderTopLeftRadius:23,borderTopRightRadius:23,padding:18,gap:12},
 comment:{paddingVertical:9,borderBottomWidth:1,borderColor:C.line,color:C.ink}
});
