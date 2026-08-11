import React from 'react'

import "./list.css";
import ChatList from '../../components/list/chatList/ChatList';
import Userinfo from '../../components/list/userInfo/Userinfo';
const List = () => {
  return (
    <div className='list'>
        <Userinfo/>
        <ChatList/>

    </div>
  )
}

export default List
