using System.IO.Pipes;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using System.Windows;
using System.Windows.Controls;
using Windows.UI.Notifications;
using Windows.UI.Notifications.Management;
namespace AlecWindows;
public sealed class ListenerWindow : Window {
 readonly TextBlock message=new(){TextWrapping=TextWrapping.Wrap,Margin=new Thickness(0,10,0,10)};
 readonly CancellationTokenSource shutdown=new();
 bool enabled;
 readonly Dictionary<string,string> aliases=new(StringComparer.OrdinalIgnoreCase){
 ["Instagram"]="Instagram",["Spotify"]="Spotify",["Spotify Music"]="Spotify",["WhatsApp"]="WhatsApp",["WhatsApp Business"]="WhatsApp Business",["Facebook"]="Facebook",["Messenger"]="Messenger",["Telegram"]="Telegram",["Telegram Desktop"]="Telegram",["Telegram X"]="Telegram X",["Gmail"]="Gmail",["LinkedIn"]="LinkedIn",["YouTube"]="YouTube",["Discord"]="Discord",["Outlook"]="Outlook",["Outlook (new)"]="Outlook",["Microsoft Outlook"]="Outlook",["Microsoft Teams"]="Microsoft Teams",["Teams"]="Microsoft Teams",["Microsoft Edge"]="Microsoft Edge",["Google Chrome"]="Chrome",["Chrome"]="Chrome",["Windows Security"]="Windows Security",["Slack"]="Slack",["Signal"]="Signal"};
 public ListenerWindow(){
  Title="ALEC Windows Notifications";Width=460;Height=300;MinWidth=400;
  var stack=new StackPanel{Margin=new Thickness(22)};
  stack.Children.Add(new TextBlock{Text="ALEC · Windows Intelligence",FontSize=22,FontWeight=FontWeights.SemiBold});
  stack.Children.Add(new TextBlock{Text="Autoriza a leitura de notificações Windows. Apenas nome da aplicação, identificador e hora são enviados localmente. Nenhum título ou mensagem.",TextWrapping=TextWrapping.Wrap});
  message.Text="Inactivo. Selecciona Autorizar para iniciar.";stack.Children.Add(message);
  var allow=new Button{Content="Autorizar e iniciar",Margin=new Thickness(0,4,0,4),Padding=new Thickness(8)};
  allow.Click+=async (_,_)=>{allow.IsEnabled=false;try{enabled=await UserNotificationListener.Current.RequestAccessAsync()==UserNotificationListenerAccessStatus.Allowed;message.Text=enabled?"Autorizado. Mantém esta janela aberta ou minimizada.":"Permissão não concedida. Verifica a privacidade Windows.";}catch{enabled=false;message.Text="API indisponível. Confirma instalação MSIX e permissões.";}finally{allow.IsEnabled=true;}};
  stack.Children.Add(allow);
  var pause=new Button{Content="Parar recepção",Margin=new Thickness(0,4,0,4),Padding=new Thickness(8)};
  pause.Click+=(_,_)=>{enabled=false;message.Text="Recepção suspensa.";};stack.Children.Add(pause);
  Content=stack;Loaded+=async (_,_)=>await Serve();Closed+=(_,_)=>shutdown.Cancel();
 }
 object Status(string status)=>new{status,items=Array.Empty<object>()};
 async Task<object> Snapshot(){
  if(!enabled)return Status("paused");
  try{
   var listener=UserNotificationListener.Current;
   if(listener.GetAccessStatus()!=UserNotificationListenerAccessStatus.Allowed){enabled=false;message.Text="Permissão Windows revogada.";return Status("denied");}
   var notifications=await listener.GetNotificationsAsync(NotificationKinds.Toast);
   if(!enabled||listener.GetAccessStatus()!=UserNotificationListenerAccessStatus.Allowed)return Status("denied");
   var items=new List<object>();
   foreach(var notification in notifications.OrderByDescending(x=>x.CreationTime).Take(512)){
    try{if(!aliases.TryGetValue(notification.AppInfo.DisplayInfo.DisplayName,out var app))continue;
     var at=notification.CreationTime.ToUnixTimeMilliseconds();var key=notification.AppInfo.AppUserModelId+"|"+notification.Id+"|"+at;
     var id=Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(key))).ToLowerInvariant();items.Add(new{app,id,at});
    }catch{}
   }
   return new{status="allowed",items};
  }catch{return Status("unavailable");}
 }
 async Task Serve(){
  while(!shutdown.IsCancellationRequested){
   try{
    using var pipe=new NamedPipeServerStream("ALEC.WindowsNotifications.V1",PipeDirection.Out,1,PipeTransmissionMode.Byte,PipeOptions.Asynchronous|PipeOptions.CurrentUserOnly);
    await pipe.WaitForConnectionAsync(shutdown.Token);
    var snapshot=await Snapshot();
    using var timeout=CancellationTokenSource.CreateLinkedTokenSource(shutdown.Token);timeout.CancelAfter(TimeSpan.FromSeconds(3));
    await pipe.WriteAsync(JsonSerializer.SerializeToUtf8Bytes(snapshot).AsMemory(),timeout.Token);await pipe.FlushAsync(timeout.Token);
   }catch(OperationCanceledException){if(shutdown.IsCancellationRequested)break;}
   catch{if(!shutdown.IsCancellationRequested)await Task.Delay(1000);}
  }
 }
 [STAThread] public static void Main(){using var mutex=new System.Threading.Mutex(true,@"Local\ALEC.WindowsNotifications.V1",out var first);if(!first)return;new Application().Run(new ListenerWindow());}
}